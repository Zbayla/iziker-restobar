-- Keeps Restobar fast with many devices. Measured before and after with supabase/tests (see supabase/README.md).
-- Nothing is removed that the website or older phone apps use.

-- 1. N+1 inside the database: these helpers ran as a separate call for every row, because "set search_path" stops
--    Postgres from merging them into the query around them. All names are written in full, so they stay safe without it.
create or replace function public.ms(t timestamptz) returns bigint language sql stable
as $$ select (extract(epoch from t) * 1000)::bigint $$;
alter function public.item_json(public.order_items) reset search_path;
alter function public.order_json(public.orders) reset search_path;
alter function public.menu_json(public.menu_items) reset search_path;
alter function public.table_json(public.dining_tables) reset search_path;
alter function public.reservation_json(public.reservations) reset search_path;

-- 2. Missing indexes, found by the load test.
create index if not exists order_items_active_idx on public.order_items (order_id) where deleted_at is null and status in ('received', 'preparing', 'ready');
create index if not exists notes_mine_unread_idx on public.notes (to_staff) where not read;

-- 3. "Nothing changed" answers must never hide a change that was still being saved. The time of the last change is kept
--    next to its number, and a device only hears "unchanged" when its last look was safely after that change.
create sequence if not exists public.sync_at_seq;
revoke all on sequence public.sync_at_seq from anon, authenticated;

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path to 'pg_catalog', 'public'
as $$ begin new.updated_at := clock_timestamp(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['orders', 'order_items', 'dining_tables', 'menu_items', 'reservations', 'guests', 'notes', 'print_jobs', 'staff_profiles', 'shifts', 'app_settings'] loop
    execute format('alter table public.%I alter column updated_at set default clock_timestamp()', t);
  end loop;
end $$;

create or replace function public.bump_ver() returns trigger language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare tx text := txid_current()::text; v bigint;
begin
  perform setval('public.sync_at_seq', (extract(epoch from clock_timestamp()) * 1000)::bigint);
  if current_setting('iziker.bumped', true) is not distinct from tx then return null; end if;
  perform set_config('iziker.bumped', tx, true);
  v := nextval('public.sync_ver_seq');
  perform set_config('iziker.ver', v::text, true);
  begin
    perform realtime.send(jsonb_build_object('v', v), 'ver', 'iziker-sync', false);
  exception when others then null;
  end;
  return null;
end $$;
-- Registering a phone for alerts changes nothing on other screens, so it no longer wakes every device.
drop trigger if exists devices_bump on public.devices;

create or replace function public.sync_unchanged(since_ms bigint, client_ver bigint) returns boolean language sql stable security definer set search_path to 'pg_catalog', 'public'
as $$ select coalesce(since_ms, 0) > 0 and client_ver = v.last_value and since_ms > a.last_value + 6000 from public.sync_ver_seq v, public.sync_at_seq a $$;

-- 4. Over-fetching: people only receive their own alerts, and phones only what the phone app shows
--    (no guest book, rota, print jobs or old bookings).
create or replace function public.sync_full(v bigint, at bigint, mine bigint, tz text, for_phone boolean) returns json language plpgsql stable set search_path to 'pg_catalog', 'public'
as $$
declare
  me text := public.app_staff_id(); day date := (timezone(tz, now()))::date;
  -- Found first, so their lines come from the index. A join read every line ever sold.
  open_ids text[] := array(select o.id from public.orders o where o.deleted_at is null and o.status = 'open');
begin
  return json_build_object('ok', true, 'ver', v, 'now', at, 'mine', mine,
    'tables', coalesce((select json_agg(public.table_json(t) order by t.sort, t.id) from public.dining_tables t where t.deleted_at is null), '[]'::json),
    'menu', coalesce((select json_agg(public.menu_json(m) order by m.sort, m.id) from public.menu_items m where m.deleted_at is null), '[]'::json),
    'orders', coalesce((select json_agg(public.order_json(o) order by o.opened_at) from public.orders o where o.id = any (open_ids)), '[]'::json),
    'items', coalesce((select json_agg(public.item_json(i) order by i.created_at, i.id) from public.order_items i where i.order_id = any (open_ids) and i.deleted_at is null), '[]'::json),
    'reservations', coalesce((select json_agg(public.reservation_json(r) order by r.date, r.time) from public.reservations r
      where r.deleted_at is null and r.date >= day - case when for_phone then 0 else 30 end), '[]'::json),
    'staff', coalesce((select json_agg(json_build_object('id', s.id, 'name', s.name, 'role', s.role, 'off', s.locked) order by s.name)
      from public.staff_profiles s where s.deleted_at is null and s.role <> 'printer'), '[]'::json),
    'notes', coalesce((select json_agg(json_build_object('id', n.id, 'to', n.to_staff, 'msg', n.msg, 'read', n.read,
        't', to_char(n.created_at at time zone tz, 'HH24:MI'), 'createdAt', public.ms(n.created_at)) order by n.created_at desc)
      from (select * from public.notes x where x.to_staff = me and (not x.read or x.created_at > now() - interval '7 days') order by x.created_at desc limit 200) n), '[]'::json),
    'settings', coalesce((select json_agg(jsonb_build_object('id', a.id) || a.data order by a.id) from public.app_settings a where not for_phone or a.id in ('service', 'print')), '[]'::json),
    'guests', case when for_phone then '[]'::json else coalesce((select json_agg(json_build_object('id', g.id, 'name', g.name, 'phone', g.phone, 'email', g.email, 'notes', g.notes,
        'deleted', g.deleted_at is not null, 'updatedAt', public.ms(g.updated_at)) order by g.name) from public.guests g where g.deleted_at is null), '[]'::json) end,
    'shifts', case when for_phone then '[]'::json else coalesce((select json_agg(json_build_object('id', s.staff_id, 'd', s.days) order by s.staff_id) from public.shifts s), '[]'::json) end,
    'shiftTypes', case when for_phone then '[]'::json else coalesce((select json_build_array(json_build_object('id', 'types', 'list', json_agg(s.label order by s.sort))) from public.shift_types s), '[]'::json) end,
    'printJobs', case when for_phone then '[]'::json else coalesce((select json_agg(json_build_object('id', j.id, 'station', j.station, 'text', j.body, 'printed', j.printed, 'at', public.ms(j.created_at)) order by j.created_at)
      from public.print_jobs j where j.printed = false), '[]'::json) end
  );
end $$;

create or replace function public.sync_changed(v bigint, at bigint, mine bigint, since_ts timestamptz, tz text, for_phone boolean) returns json language plpgsql stable set search_path to 'pg_catalog', 'public'
as $$
declare me text := public.app_staff_id();
begin
  return json_build_object('ok', true, 'ver', v, 'now', at, 'mine', mine,
    'tables', coalesce((select json_agg(public.table_json(t) order by t.sort, t.id) from public.dining_tables t where t.updated_at > since_ts), '[]'::json),
    'menu', coalesce((select json_agg(public.menu_json(m) order by m.sort, m.id) from public.menu_items m where m.updated_at > since_ts), '[]'::json),
    'orders', coalesce((select json_agg(public.order_json(o) order by o.opened_at) from public.orders o where o.updated_at > since_ts), '[]'::json),
    'items', coalesce((select json_agg(public.item_json(i) order by i.created_at, i.id) from public.order_items i where i.updated_at > since_ts), '[]'::json),
    'reservations', coalesce((select json_agg(public.reservation_json(r) order by r.date, r.time) from public.reservations r where r.updated_at > since_ts), '[]'::json),
    'staff', case when exists (select 1 from public.staff_profiles s where s.updated_at > since_ts) then coalesce((
      select json_agg(json_build_object('id', s.id, 'name', s.name, 'role', s.role, 'off', s.locked) order by s.name)
      from public.staff_profiles s where s.deleted_at is null and s.role <> 'printer'), '[]'::json) else '[]'::json end,
    'notes', coalesce((select json_agg(json_build_object('id', n.id, 'to', n.to_staff, 'msg', n.msg, 'read', n.read,
        't', to_char(n.created_at at time zone tz, 'HH24:MI'), 'createdAt', public.ms(n.created_at)) order by n.created_at desc)
      from public.notes n where n.updated_at > since_ts and n.to_staff = me), '[]'::json),
    'settings', coalesce((select json_agg(jsonb_build_object('id', a.id) || a.data order by a.id) from public.app_settings a
      where a.updated_at > since_ts and (not for_phone or a.id in ('service', 'print'))), '[]'::json),
    'guests', case when for_phone then '[]'::json else coalesce((select json_agg(json_build_object('id', g.id, 'name', g.name, 'phone', g.phone, 'email', g.email, 'notes', g.notes,
        'deleted', g.deleted_at is not null, 'updatedAt', public.ms(g.updated_at)) order by g.name) from public.guests g where g.updated_at > since_ts), '[]'::json) end,
    'shifts', case when for_phone then '[]'::json else coalesce((select json_agg(json_build_object('id', s.staff_id, 'd', s.days) order by s.staff_id) from public.shifts s where s.updated_at > since_ts), '[]'::json) end,
    'shiftTypes', case when for_phone then '[]'::json else coalesce((select json_build_array(json_build_object('id', 'types', 'list', json_agg(s.label order by s.sort))) from public.shift_types s), '[]'::json) end,
    'printJobs', case when for_phone then '[]'::json else coalesce((select json_agg(json_build_object('id', j.id, 'station', j.station, 'text', j.body, 'printed', j.printed, 'at', public.ms(j.created_at)) order by j.created_at)
      from public.print_jobs j where j.updated_at > since_ts), '[]'::json) end
  );
end $$;

create or replace function public.sync_read(since_ms bigint, client_ver bigint, for_phone boolean, mine bigint) returns json language plpgsql stable set search_path to 'pg_catalog', 'public'
as $$
declare v bigint; at bigint; tz text;
begin
  if public.app_role() not in ('admin', 'server', 'kitchen', 'bar') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  -- Both are read before the data, so a change that lands in between is simply sent again next time.
  v := public.sync_ver();
  at := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  if public.sync_unchanged(since_ms, client_ver) then return json_build_object('ok', true, 'unchanged', true, 'ver', v, 'now', at); end if;
  tz := public.service_tz();
  -- Looks back 6 seconds more (apps already take 2): longer than any save may run, so a slow one is never missed.
  if coalesce(since_ms, 0) <= 0 then return public.sync_full(v, at, mine, tz, for_phone); end if;
  return public.sync_changed(v, at, mine, to_timestamp((since_ms - 6000) / 1000.0), tz, for_phone);
end $$;
-- The website keeps calling sync_delta. Phones call app_changes. (json, not jsonb: jsonb rebuilds the whole answer at every level.)
drop function if exists public.sync_delta(bigint, bigint);
create function public.sync_delta(since_ms bigint, client_ver bigint) returns json language plpgsql stable set search_path to 'pg_catalog', 'public'
as $$ begin return public.sync_read(since_ms, client_ver, false, null); end $$;
create or replace function public.app_changes(since_ms bigint, client_ver bigint) returns json language plpgsql stable set search_path to 'pg_catalog', 'public'
as $$ begin return public.sync_read(since_ms, client_ver, true, null); end $$;

-- 5. Many small requests per tap: a phone now sends one action as one request. Everything in it is saved, or nothing.
--    It runs with the caller's own rights, so the same access rules and checks apply as for single saves.
create or replace function public.save_changes(ops jsonb, since_ms bigint, client_ver bigint) returns json language plpgsql set search_path to 'pg_catalog', 'public'
as $$
declare
  allowed constant jsonb := '{
    "orders": ["id","table_id","status","discount_pct","server_id","payment_method","tip","tip_to","opened_at"],
    "order_items": ["id","order_id","table_id","menu_id","name","qty","price","station","note","seat","status","edited","printed","served_by","removed"],
    "dining_tables": ["id","label","zone","seats","status","server_id"],
    "reservations": ["id","name","phone","email","date","time","party","table_id","notes","source","status"],
    "notes": ["id","to_staff","msg","read"],
    "print_jobs": ["id","station","body","printed"],
    "menu_items": ["id","name","category","station","price","description","ingredients","stock","sold_out","sort","deleted_at"]
  }';
  op jsonb; t text; wanted text[]; ids text[]; n int;
begin
  if public.app_role() not in ('admin', 'server', 'kitchen', 'bar') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  if jsonb_typeof(ops) is distinct from 'array' or jsonb_array_length(ops) not between 1 and 30 then perform public.raise_app('invalid', 'Nothing to save'); end if;
  for op in select e.v from jsonb_array_elements(ops) with ordinality e(v, k) order by e.k loop
    t := coalesce(op ->> 'table', '');
    if not allowed ? t then perform public.raise_app('invalid', 'Unknown change'); end if;
    if op ->> 'op' = 'insert' then
      if jsonb_array_length(op -> 'rows') not between 1 and 500 then perform public.raise_app('invalid', 'Too much at once'); end if;
      select array_agg(k order by k) into wanted from jsonb_object_keys(op -> 'rows' -> 0) k;
    elsif op ->> 'op' = 'update' then
      select array_agg(k order by k) into wanted from jsonb_object_keys(op -> 'row') k;
      if 'id' = any (wanted) then perform public.raise_app('invalid', 'Unknown change'); end if;
    else
      perform public.raise_app('invalid', 'Unknown change');
    end if;
    if wanted is null or exists (select 1 from unnest(wanted) w where not (allowed -> t) ? w) then perform public.raise_app('invalid', 'Unknown change'); end if;
    if op ->> 'op' = 'insert' then
      -- Rows that arrived during an earlier try are left out, so sending again never orders twice. Sorted, so two
      -- waiters ordering the same dishes wait for each other instead of blocking each other.
      execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_recordset(null::public.%1$I, $1) r where not exists (select 1 from public.%1$I x where x.id = r.id) order by %3$s on conflict (id) do nothing',
        t, (select string_agg(format('%I', w), ', ') from unnest(wanted) w), case when t = 'order_items' then 'r.menu_id, r.id' else 'r.id' end) using op -> 'rows';
    else
      select array_agg(distinct x order by x) into ids from jsonb_array_elements_text(op -> 'ids') x;
      execute format('update public.%1$I x set %2$s from jsonb_populate_record(null::public.%1$I, $1) r where x.id = any ($2)',
        t, (select string_agg(format('%1$I = r.%1$I', w), ', ') from unnest(wanted) w)) using op -> 'row', ids;
      get diagnostics n = row_count;
      if n < coalesce(cardinality(ids), 0) then perform public.raise_app('conflict', 'This changed on another device. Check it and try again.'); end if;
    end if;
  end loop;
  return public.sync_read(since_ms, client_ver, true, nullif(current_setting('iziker.ver', true), '')::bigint);
end $$;

-- 6. Missing caching: today's figures are worked out once and shared, instead of once per device.
create table if not exists private.cache (key text primary key, ver bigint not null, at timestamptz not null default clock_timestamp(), data jsonb not null);
alter table private.cache enable row level security;
do $$ begin
  if to_regprocedure('public.dashboard_compute()') is null then alter function public.dashboard_stats() rename to dashboard_compute; end if;
end $$;
create or replace function public.dashboard_stats() returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare c private.cache; v bigint := public.sync_ver(); k text := 'dashboard ' || public.service_today();
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' and public.app_role() not in ('admin', 'server', 'kitchen', 'bar') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  select * into c from private.cache where key = k;
  if c.at > clock_timestamp() - interval '5 seconds' or (c.ver = v and c.at > clock_timestamp() - interval '1 minute') then return c.data; end if;
  -- One device refreshes the figures; the others get the last ones meanwhile.
  if not pg_try_advisory_xact_lock(hashtext('restobar dashboard')) and c.at > clock_timestamp() - interval '1 minute' then return c.data; end if;
  c.data := public.dashboard_compute();
  insert into private.cache (key, ver, data) values (k, v, c.data) on conflict (key) do update set ver = excluded.ver, data = excluded.data, at = clock_timestamp();
  return c.data;
end $$;

-- 7. Past orders: pick the page first, then fetch its lines and payments together (they were read order by order).
create or replace function public.history(p_from bigint, p_to bigint, p_q text, p_server_id text, p_min_total numeric, p_limit integer) returns jsonb language plpgsql stable set search_path to 'pg_catalog', 'public'
as $$
declare
  lim int := least(greatest(coalesce(p_limit, 100), 1), 300);
  from_ts timestamptz := case when coalesce(p_from, 0) <= 0 then '-infinity'::timestamptz else to_timestamp(p_from / 1000.0) end;
  to_ts timestamptz := case when coalesce(p_to, 0) <= 0 then 'infinity'::timestamptz else to_timestamp(p_to / 1000.0) end;
  q text := replace(replace(lower(btrim(coalesce(p_q, ''))), '%', ''), '_', '');
  ids text[]; total bigint;
begin
  if public.app_role() not in ('admin', 'server') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  with hit as materialized (select distinct i.order_id from public.order_items i where q <> '' and lower(i.name) like '%' || q || '%'),
  matched as materialized (
    select o.id, o.updated_at from public.orders o
    left join public.dining_tables t on t.id = o.table_id left join public.staff_profiles s on s.id = o.server_id left join hit on hit.order_id = o.id
    where o.status = 'closed' and o.deleted_at is null and o.updated_at >= from_ts and o.updated_at <= to_ts
      and (coalesce(p_server_id, '') = '' or o.server_id = p_server_id) and (coalesce(p_min_total, 0) <= 0 or o.total >= p_min_total)
      and (q = '' or hit.order_id is not null or lower(coalesce(t.label, '') || ' ' || coalesce(s.name, '') || ' ' || o.id) like '%' || q || '%'))
  select (select count(*) from matched), (select array_agg(x.id) from (select m.id from matched m order by m.updated_at desc limit lim) x) into total, ids;
  return jsonb_build_object('ok', true, 'total', total, 'orders', coalesce((
    with li as (select i.order_id, jsonb_agg(public.item_json(i) order by i.created_at, i.id) as rows from public.order_items i where i.order_id = any (ids) group by 1),
    pa as (select p.order_id, jsonb_agg(jsonb_build_object('id', p.id, 'orderId', p.order_id, 'method', p.method, 'amount', p.amount, 'createdAt', public.ms(p.created_at)) order by p.created_at) as rows
      from public.payments p where p.order_id = any (ids) group by 1)
    select jsonb_agg(public.order_json(o) || jsonb_build_object('tableLabel', coalesce(t.label, o.table_id), 'serverName', coalesce(s.name, ''),
      'items', coalesce(li.rows, '[]'::jsonb), 'payments', coalesce(pa.rows, '[]'::jsonb)) order by o.updated_at desc)
    from public.orders o left join public.dining_tables t on t.id = o.table_id left join public.staff_profiles s on s.id = o.server_id
    left join li on li.order_id = o.id left join pa on pa.order_id = o.id where o.id = any (ids)), '[]'::jsonb));
end $$;

-- 8. The admin dashboard's report for any period up to a year.
create or replace function public.admin_report(p_from date, p_to date) returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare tz text := public.service_tz(); a timestamptz; b timestamptz; k text; r jsonb; v bigint := public.sync_ver();
begin
  if public.app_role() <> 'admin' then perform public.raise_app('forbidden', 'Admins only'); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then perform public.raise_app('invalid', 'Pick a period of up to one year'); end if;
  k := 'report ' || p_from || ' ' || p_to;
  select data into r from private.cache where key = k and (at > clock_timestamp() - interval '20 seconds' or (ver = v and at > clock_timestamp() - interval '10 minutes'));
  if found then return r; end if;
  a := p_from::timestamp at time zone tz; b := (p_to + 1)::timestamp at time zone tz;
  with o as materialized (select id, server_id, total, tip, subtotal, closed_at from public.orders where status = 'closed' and deleted_at is null and closed_at >= a and closed_at < b),
  i as materialized (select x.name, x.station, x.qty, x.qty * x.price as money from public.order_items x join o on o.id = x.order_id where x.status <> 'void' and x.deleted_at is null)
  select jsonb_build_object(
    'from', p_from, 'to', p_to, 'bills', (select count(*) from o), 'revenue', (select coalesce(sum(total), 0) from o), 'tips', (select coalesce(sum(tip), 0) from o),
    'discounts', (select coalesce(sum(subtotal - total), 0) from o),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'revenue', coalesce(x.r, 0), 'bills', coalesce(x.n, 0)) order by d), '[]'::jsonb)
      from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
      left join (select (closed_at at time zone tz)::date as day, sum(total) r, count(*) n from o group by 1) x on x.day = d::date),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'qty', q, 'revenue', m) order by q desc, name), '[]'::jsonb) from (select name, sum(qty) q, sum(money) m from i group by name order by 2 desc, 1 limit 10) x),
    'stations', (select coalesce(jsonb_object_agg(station, m), '{}'::jsonb) from (select station, sum(money) m from i group by 1) x),
    'payments', (select coalesce(jsonb_object_agg(method, m), '{}'::jsonb) from (select p.method, sum(p.amount) m from public.payments p join o on o.id = p.order_id group by 1) x),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', coalesce(s.name, 'No waiter'), 'bills', x.n, 'revenue', x.r, 'tips', x.t) order by x.r desc), '[]'::jsonb)
      from (select server_id as id, count(*) n, sum(total) r, sum(tip) t from o group by 1) x left join public.staff_profiles s on s.id = x.id),
    'bookings', (select jsonb_build_object('total', count(*), 'guests', coalesce(sum(party), 0), 'noShow', count(*) filter (where status = 'no_show'), 'cancelled', count(*) filter (where status = 'cancelled'))
      from public.reservations where deleted_at is null and date >= p_from and date <= p_to)
  ) into r;
  insert into private.cache (key, ver, data) values (k, v, r) on conflict (key) do update set ver = excluded.ver, data = excluded.data, at = clock_timestamp();
  return r;
end $$;

revoke execute on function public.dashboard_compute() from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['ms(timestamptz)', 'sync_unchanged(bigint, bigint)', 'sync_full(bigint, bigint, bigint, text, boolean)', 'sync_changed(bigint, bigint, bigint, timestamptz, text, boolean)', 'sync_read(bigint, bigint, boolean, bigint)', 'sync_delta(bigint, bigint)',
      'app_changes(bigint, bigint)', 'save_changes(jsonb, bigint, bigint)', 'history(bigint, bigint, text, text, numeric, integer)', 'admin_report(date, date)', 'dashboard_stats()'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated, service_role';
  end loop;
end $$;
notify pgrst, 'reload schema';
