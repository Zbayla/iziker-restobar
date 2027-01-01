-- Undoes 20270101150000_scale.sql and 20270101160000_alerts.sql. Made from the database as it was before them.
-- No orders, bookings, menu or staff are touched. The new phone app and its admin screens stop working after this:
-- put back the earlier website and the push-dispatch function (version 3) as well.
begin;
select cron.unschedule(jobid) from cron.job where jobname = 'iziker-restobar-push';
drop trigger if exists item_alerts_ins on public.order_items;
drop trigger if exists item_alerts_upd on public.order_items;
drop trigger if exists note_copy on public.notes;
drop trigger if exists notes_queue on public.notes;
drop function if exists public.sync_delta(bigint, bigint), public.app_changes(bigint, bigint), public.save_changes(jsonb, bigint, bigint), public.sync_read(bigint, bigint, boolean, bigint),
  public.sync_changed(bigint, bigint, bigint, timestamptz, text, boolean), public.sync_full(bigint, bigint, bigint, text, boolean), public.sync_unchanged(bigint, bigint),
  public.admin_report(date, date), public.dashboard_stats(), public.dashboard_compute(), public.alerts_on(text, text, text), public.alerts_off(text),
  public.push_done(jsonb), public.push_setup(text, jsonb, text, text), public.push_take(integer),
  private.items_added(), private.items_changed(), private.order_alerts(jsonb), private.note_copy(), private.notes_queue(), private.push_tick(), private.push_wake();

CREATE OR REPLACE FUNCTION public.ms(t timestamp with time zone)
 RETURNS bigint
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select case when t is null then null else (extract(epoch from t) * 1000)::bigint end
$function$
;

CREATE OR REPLACE FUNCTION public.menu_json(m menu_items)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select jsonb_build_object(
    'id', m.id, 'name', m.name, 'category', m.category, 'station', m.station,
    'price', m.price, 'image', m.image, 'soldOut', m.sold_out, 'description', m.description,
    'sort', m.sort, 'stock', m.stock, 'ingredients', to_jsonb(m.ingredients),
    'updatedAt', public.ms(m.updated_at), 'deleted', m.deleted_at is not null
  )
$function$
;

CREATE OR REPLACE FUNCTION public.table_json(t dining_tables)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select jsonb_build_object(
    'id', t.id, 'label', t.label, 'zone', t.zone, 'seats', t.seats,
    'x', t.x, 'y', t.y, 'w', t.w, 'h', t.h, 'shape', t.shape, 'rotation', t.rotation, 'status', t.status,
    'serverId', coalesce(t.server_id, ''), 'reservationId', coalesce(t.reservation_id, ''),
    'sort', t.sort, 'updatedAt', public.ms(t.updated_at), 'deleted', t.deleted_at is not null
  )
$function$
;

CREATE OR REPLACE FUNCTION public.dashboard_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  jwt_role text := coalesce(auth.jwt() ->> 'role', '');
  role text := public.app_role();
  tz text := public.service_tz();
  today date;
  start_ts timestamptz;
  end_ts timestamptz;
  served jsonb;
  pipeline jsonb;
  revenue numeric;
  closed_n int;
  closed_total numeric;
  open_n int;
  open_tables int;
  month_n int;
  year_n int;
  months jsonb;
  top jsonb;
  staff jsonb;
begin
  if jwt_role <> 'service_role' and role not in ('admin', 'server', 'kitchen', 'bar') then
    perform public.raise_app('forbidden', 'Your role cannot do this');
  end if;
  today := (timezone(tz, now()))::date;
  start_ts := today::timestamp at time zone tz;
  end_ts := (today + 1)::timestamp at time zone tz;

  select jsonb_build_object(
    'dish', coalesce(sum(i.qty) filter (where m.category is distinct from 'Chicha' and i.station = 'kitchen'), 0),
    'chicha', coalesce(sum(i.qty) filter (where m.category = 'Chicha'), 0),
    'drink', coalesce(sum(i.qty) filter (where m.category is distinct from 'Chicha' and i.station = 'bar'), 0)
  ) into served
  from public.order_items i
  left join public.menu_items m on m.id = i.menu_id
  where i.deleted_at is null and i.status = 'served'
    and i.updated_at >= start_ts and i.updated_at < end_ts;

  select jsonb_build_object(
    'dish', jsonb_build_object(
      'wait', coalesce(sum(i.qty) filter (where bucket = 'dish' and i.status = 'received'), 0),
      'go', coalesce(sum(i.qty) filter (where bucket = 'dish' and i.status = 'preparing'), 0),
      'ready', coalesce(sum(i.qty) filter (where bucket = 'dish' and i.status = 'ready'), 0)),
    'drink', jsonb_build_object(
      'wait', coalesce(sum(i.qty) filter (where bucket = 'drink' and i.status = 'received'), 0),
      'go', coalesce(sum(i.qty) filter (where bucket = 'drink' and i.status = 'preparing'), 0),
      'ready', coalesce(sum(i.qty) filter (where bucket = 'drink' and i.status = 'ready'), 0)),
    'chicha', jsonb_build_object(
      'wait', coalesce(sum(i.qty) filter (where bucket = 'chicha' and i.status = 'received'), 0),
      'go', coalesce(sum(i.qty) filter (where bucket = 'chicha' and i.status = 'preparing'), 0),
      'ready', coalesce(sum(i.qty) filter (where bucket = 'chicha' and i.status = 'ready'), 0))
  ) into pipeline
  from (
    select i.*, case when m.category = 'Chicha' then 'chicha' when i.station = 'kitchen' then 'dish' else 'drink' end as bucket
    from public.order_items i
    join public.orders o on o.id = i.order_id
    left join public.menu_items m on m.id = i.menu_id
    where i.deleted_at is null and o.deleted_at is null and o.status = 'open'
      and i.status in ('received', 'preparing', 'ready')
  ) i;

  select count(*), coalesce(sum(o.total), 0)
    into closed_n, closed_total
  from public.orders o
  where o.deleted_at is null and o.status = 'closed'
    and o.closed_at >= start_ts and o.closed_at < end_ts;

  select coalesce(sum(p.amount), 0) into revenue
  from public.payments p
  join public.orders o on o.id = p.order_id
  where o.deleted_at is null and o.status = 'closed'
    and o.closed_at >= start_ts and o.closed_at < end_ts;

  select count(*) into open_n from public.orders where deleted_at is null and status = 'open';

  select count(*) into open_tables from public.dining_tables t
  where t.deleted_at is null and (
    t.status in ('seated', 'ordering', 'waiting', 'served', 'billed')
    or exists (select 1 from public.orders o where o.table_id = t.id and o.status = 'open' and o.deleted_at is null)
  );

  select coalesce(jsonb_agg(coalesce(c.n, 0) order by gs.m), '[]'::jsonb),
         coalesce(sum(c.n) filter (where gs.m = extract(month from today)), 0),
         coalesce(sum(c.n), 0)
    into months, month_n, year_n
  from generate_series(1, 12) as gs(m)
  left join (
    select extract(month from r.date)::int as m, count(*) as n
    from public.reservations r
    where r.deleted_at is null and r.status <> 'cancelled'
      and r.date >= date_trunc('year', today)::date
      and r.date < (date_trunc('year', today) + interval '1 year')::date
    group by 1
  ) c on c.m = gs.m;

  select coalesce(jsonb_agg(jsonb_build_object('name', q.name, 'qty', q.qty) order by q.qty desc, q.name), '[]'::jsonb)
    into top
  from (
    select i.name, sum(i.qty)::int as qty
    from public.order_items i
    where i.deleted_at is null and i.status = 'served'
      and i.updated_at >= start_ts and i.updated_at < end_ts
    group by i.name
    order by sum(i.qty) desc, i.name
    limit 5
  ) q;

  with sv as (
    select i.served_by as id, sum(i.qty) as n from public.order_items i
    where i.deleted_at is null and i.status = 'served'
      and i.updated_at >= start_ts and i.updated_at < end_ts
    group by 1
  ), tp as (
    select o.server_id as id, sum(o.tip) as n from public.orders o
    where o.deleted_at is null and o.status = 'closed' and o.tip_to = 'waiter'
      and o.closed_at >= start_ts and o.closed_at < end_ts
    group by 1
  ), tb as (
    select t.server_id as id, count(*) as n from public.dining_tables t
    where t.deleted_at is null and t.status in ('seated', 'ordering', 'waiting', 'served', 'billed')
    group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'name', s.name,
    'served', coalesce(sv.n, 0),
    'tips', coalesce(tp.n, 0),
    'tables', coalesce(tb.n, 0)
  ) order by s.name), '[]'::jsonb) into staff
  from public.staff_profiles s
  left join sv on sv.id = s.id
  left join tp on tp.id = s.id
  left join tb on tb.id = s.id
  where s.deleted_at is null and s.role <> 'printer';

  return jsonb_build_object(
    'timezone', tz,
    'today', to_char(today, 'YYYY-MM-DD'),
    'monthIndex', extract(month from today)::int - 1,
    'served', served,
    'pipeline', pipeline,
    'revenue', revenue,
    'closedOrders', closed_n,
    'closedTotal', closed_total,
    'openOrders', open_n,
    'openTables', open_tables,
    'reservationsMonth', month_n,
    'reservationsYear', year_n,
    'months', months,
    'topItems', top,
    'staff', staff,
    'tips', (select coalesce(sum(o.tip), 0) from public.orders o where o.deleted_at is null and o.status = 'closed' and o.closed_at >= start_ts and o.closed_at < end_ts),
    'teamTips', (select coalesce(sum(o.tip), 0) from public.orders o where o.deleted_at is null and o.status = 'closed' and o.tip_to = 'team' and o.closed_at >= start_ts and o.closed_at < end_ts)
  );
end $function$
;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  new.updated_at = now();
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.enqueue_push()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  lbl text;
  srv text;
begin
  if tg_op = 'INSERT' and new.status = 'received' and new.deleted_at is null then
    select label into lbl from public.dining_tables where id = new.table_id;
    insert into public.push_queue (kind, payload) values (
      'new',
      jsonb_build_object(
        'orderId', new.order_id, 'station', new.station, 'tableId', new.table_id,
        'tableLabel', coalesce(lbl, new.table_id), 'qty', new.qty, 'name', new.name
      )
    );
  elsif tg_op = 'UPDATE' and new.status = 'ready' and old.status is distinct from 'ready' then
    select t.label, coalesce(t.server_id, o.server_id) into lbl, srv
    from public.orders o left join public.dining_tables t on t.id = o.table_id
    where o.id = new.order_id;
    insert into public.push_queue (kind, payload) values (
      'ready',
      jsonb_build_object(
        'orderId', new.order_id, 'tableId', new.table_id, 'tableLabel', coalesce(lbl, new.table_id),
        'serverId', srv, 'name', new.name
      )
    );
  end if;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.bump_ver()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare tx text := txid_current()::text; v bigint;
begin
  if current_setting('iziker.bumped', true) is not distinct from tx then return null; end if;
  perform set_config('iziker.bumped', tx, true);
  v := nextval('public.sync_ver_seq');
  begin
    perform realtime.send(jsonb_build_object('v', v), 'ver', 'iziker-sync', false);
  exception when others then null;
  end;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.reservation_json(r reservations)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select jsonb_build_object(
    'id', r.id, 'name', r.name, 'phone', r.phone, 'email', r.email,
    'date', to_char(r.date, 'YYYY-MM-DD'), 'time', r.time, 'party', r.party,
    'tableId', coalesce(r.table_id, ''), 'notes', r.notes, 'src', r.source, 'source', r.source,
    'status', r.status, 'guestId', r.guest_id,
    'createdAt', public.ms(r.created_at), 'updatedAt', public.ms(r.updated_at),
    'deleted', r.deleted_at is not null
  )
$function$
;

CREATE OR REPLACE FUNCTION public.order_json(o orders)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select jsonb_build_object(
    'id', o.id, 'tableId', o.table_id, 'serverId', coalesce(o.server_id, ''),
    'status', o.status, 'open', o.status = 'open', 'discountPct', o.discount_pct,
    'subtotal', o.subtotal, 'total', o.total, 'paid', o.paid,
    'paymentMethod', o.payment_method, 'openedAt', public.ms(o.opened_at),
    'tip', o.tip, 'tipTo', o.tip_to,
    'by', coalesce(o.server_id, ''), 'createdAt', public.ms(o.created_at),
    'updatedAt', public.ms(o.updated_at), 'deleted', o.deleted_at is not null
  )
$function$
;

CREATE OR REPLACE FUNCTION public.history(p_from bigint, p_to bigint, p_q text, p_server_id text, p_min_total numeric, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  role text := public.app_role();
  lim int := least(greatest(coalesce(p_limit, 100), 1), 300);
  from_ts timestamptz := case when coalesce(p_from, 0) <= 0 then '-infinity'::timestamptz else to_timestamp(p_from / 1000.0) end;
  to_ts timestamptz := case when coalesce(p_to, 0) <= 0 then 'infinity'::timestamptz else to_timestamp(p_to / 1000.0) end;
  q text := replace(replace(lower(btrim(coalesce(p_q, ''))), '%', ''), '_', '');
  payload jsonb;
begin
  if role not in ('admin', 'server') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  with matched as (
    select o.id
    from public.orders o
    left join public.dining_tables t on t.id = o.table_id
    left join public.staff_profiles s on s.id = o.server_id
    where o.status = 'closed' and o.deleted_at is null
      and o.updated_at >= from_ts and o.updated_at <= to_ts
      and (coalesce(p_server_id, '') = '' or o.server_id = p_server_id)
      and (coalesce(p_min_total, 0) <= 0 or o.total >= p_min_total)
      and (
        q = '' or lower(
          coalesce(t.label, '') || ' ' || coalesce(s.name, '') || ' ' || o.id || ' ' ||
          coalesce((select string_agg(i.name, ' ') from public.order_items i where i.order_id = o.id), '')
        ) like '%' || q || '%'
      )
  )
  select jsonb_build_object(
    'ok', true,
    'total', (select count(*) from matched),
    'orders', coalesce((
      select jsonb_agg(page.obj order by page.sort_at desc)
      from (
        select public.order_json(o) || jsonb_build_object(
          'tableLabel', coalesce(t.label, o.table_id),
          'serverName', coalesce(s.name, ''),
          'items', coalesce((select jsonb_agg(public.item_json(i) order by i.created_at) from public.order_items i where i.order_id = o.id), '[]'::jsonb),
          'payments', coalesce((select jsonb_agg(jsonb_build_object(
            'id', p.id, 'orderId', p.order_id, 'method', p.method, 'amount', p.amount, 'createdAt', public.ms(p.created_at)
          ) order by p.created_at) from public.payments p where p.order_id = o.id), '[]'::jsonb)
        ) as obj,
        o.updated_at as sort_at
        from matched m
        join public.orders o on o.id = m.id
        left join public.dining_tables t on t.id = o.table_id
        left join public.staff_profiles s on s.id = o.server_id
        order by o.updated_at desc
        limit lim
      ) page
    ), '[]'::jsonb)
  ) into payload;
  return payload;
end $function$
;

CREATE OR REPLACE FUNCTION public.claim_push(p_limit integer DEFAULT 100)
 RETURNS SETOF push_queue
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  update public.push_queue q set sent_at = now()
  where q.id in (select id from public.push_queue where sent_at is null order by created_at limit p_limit for update skip locked)
  returning q.*;
$function$
;

CREATE OR REPLACE FUNCTION public.item_json(i order_items)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select jsonb_build_object(
    'id', i.id, 'orderId', i.order_id, 'tableId', i.table_id, 'menuId', i.menu_id,
    'name', i.name, 'qty', i.qty, 'price', i.price, 'station', i.station,
    'note', i.note, 'seat', i.seat, 'status', i.status, 'edited', i.edited,
    'printed', i.printed, 'by', coalesce(i.served_by, ''), 'removed', to_jsonb(i.removed),
    'createdAt', public.ms(i.created_at), 'updatedAt', public.ms(i.updated_at),
    'deleted', i.deleted_at is not null
  )
$function$
;

CREATE OR REPLACE FUNCTION public.sync_delta(since_ms bigint, client_ver bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v bigint;
  full_load boolean;
  role text := public.app_role();
  tz text := public.service_tz();
begin
  if role not in ('admin', 'server', 'kitchen', 'bar') then
    perform public.raise_app('forbidden', 'Your role cannot do this');
  end if;
  v := public.sync_ver();
  if coalesce(since_ms, 0) > 0 and client_ver = v then
    return jsonb_build_object(
      'ok', true, 'unchanged', true, 'ver', v,
      'now', (extract(epoch from clock_timestamp()) * 1000)::bigint
    );
  end if;
  full_load := coalesce(since_ms, 0) <= 0;
  -- deltas: separate index-friendly function
  if not full_load then return public.sync_delta_changes(since_ms, v, tz); end if;

  return jsonb_build_object(
    'ok', true,
    'ver', v,
    'now', (extract(epoch from clock_timestamp()) * 1000)::bigint,
    'tables', coalesce((
      select jsonb_agg(public.table_json(t) order by t.sort, t.id) from public.dining_tables t
      where t.deleted_at is null
    ), '[]'::jsonb),
    'menu', coalesce((
      select jsonb_agg(public.menu_json(m) order by m.sort, m.id) from public.menu_items m
      where m.deleted_at is null
    ), '[]'::jsonb),
    'orders', coalesce((
      select jsonb_agg(public.order_json(o) order by o.opened_at) from public.orders o
      where o.deleted_at is null and o.status = 'open'
    ), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(public.item_json(i) order by i.created_at) from public.order_items i
      join public.orders o on o.id = i.order_id
      where o.status = 'open' and o.deleted_at is null and i.deleted_at is null
    ), '[]'::jsonb),
    'reservations', coalesce((
      select jsonb_agg(public.reservation_json(r) order by r.date, r.time) from public.reservations r
      where r.deleted_at is null and r.date >= (timezone(tz, now()))::date - 30
    ), '[]'::jsonb),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role, 'off', s.locked) order by s.name)
      from public.staff_profiles s where s.deleted_at is null and s.role <> 'printer'
    ), '[]'::jsonb),
    'guests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'name', g.name, 'phone', g.phone, 'email', g.email, 'notes', g.notes,
        'deleted', g.deleted_at is not null, 'updatedAt', public.ms(g.updated_at)
      ) order by g.name) from public.guests g
      where g.deleted_at is null
    ), '[]'::jsonb),
    'shifts', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.staff_id, 'd', s.days) order by s.staff_id)
      from public.shifts s
    ), '[]'::jsonb),
    'shiftTypes', coalesce((
      select jsonb_build_array(jsonb_build_object('id', 'types', 'list', jsonb_agg(s.label order by s.sort)))
      from public.shift_types s
    ), '[]'::jsonb),
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id, 'to', n.to_staff, 'msg', n.msg, 'read', n.read,
        't', to_char(n.created_at at time zone tz, 'HH24:MI'),
        'createdAt', public.ms(n.created_at)
      ) order by n.created_at desc) from public.notes n
      where n.read = false or n.created_at > now() - interval '7 days'
    ), '[]'::jsonb),
    'printJobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id, 'station', j.station, 'text', j.body, 'printed', j.printed, 'at', public.ms(j.created_at)
      ) order by j.created_at) from public.print_jobs j
      where j.printed = false
    ), '[]'::jsonb),
    'settings', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id) || a.data order by a.id)
      from public.app_settings a
    ), '[]'::jsonb)
  );
end $function$
;

-- who may run what
revoke all on function public.claim_push(integer) from public, anon, authenticated;
grant execute on function public.claim_push(integer) to service_role;
revoke all on function public.enqueue_push() from public, anon, authenticated;
grant execute on function public.enqueue_push() to service_role;
revoke all on function public.dashboard_stats() from public, anon;
grant execute on function public.dashboard_stats() to authenticated, service_role;
revoke all on function public.sync_delta(bigint, bigint) from public, anon;
grant execute on function public.sync_delta(bigint, bigint) to authenticated, service_role;
-- triggers
CREATE TRIGGER devices_bump AFTER INSERT OR DELETE OR UPDATE ON public.devices FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER order_items_push AFTER INSERT OR UPDATE OF status ON public.order_items FOR EACH ROW EXECUTE FUNCTION enqueue_push();
alter table public.devices drop constraint if exists devices_known_service, drop column if exists p256dh, drop column if exists auth;
delete from public.push_queue where kind = 'note';
alter table public.push_queue drop constraint if exists push_queue_kind_check;
alter table public.push_queue add constraint push_queue_kind_check CHECK ((kind = ANY (ARRAY['new'::text, 'ready'::text])));
-- The new indexes, the spare push_queue columns and the private tables stay: they do no harm.
commit;
