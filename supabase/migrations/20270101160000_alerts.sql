-- Alerts that reach every version of Restobar.
-- Before: each app wrote its own alerts after saving (lost if it closed in between, worded differently per version),
-- and push marked an alert as sent before sending it. Now: the database writes each alert together with the change itself,
-- and a queue with retries delivers it to phones and browsers that are closed.

-- 1. The database writes the alerts.
create or replace function private.order_alerts(msgs jsonb) returns void language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
begin
  -- msgs: [{"to": "s3"} or {"role": "kitchen"}, "msg": "..."]. Locked accounts and the person who made the change get nothing.
  insert into public.notes (id, to_staff, msg)
  select 'a' || replace(gen_random_uuid()::text, '-', ''), s.id, left(m.v ->> 'msg', 400)
  from jsonb_array_elements(msgs) m(v)
  join public.staff_profiles s on (s.id = m.v ->> 'to' or s.role::text = m.v ->> 'role')
  where s.deleted_at is null and not s.locked and s.id <> public.app_staff_id();
end $$;

create or replace function private.items_added() returns trigger language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare msgs jsonb;
begin
  select jsonb_agg(jsonb_build_object('role', x.station, 'msg', case when x.allergy then '⚠ Allergy note. ' else '' end || x.label || ': ' || x.qty || ' new ' ||
      case when x.station = 'bar' then case when x.qty = 1 then 'drink' else 'drinks' end else case when x.qty = 1 then 'dish' else 'dishes' end end)) into msgs
  from (select i.station::text as station, coalesce(t.label, i.table_id) as label, sum(i.qty) as qty, bool_or(i.note ~* 'allerg|nut|gluten|lactose') as allergy
    from new_rows i left join public.dining_tables t on t.id = i.table_id
    where i.status = 'received' and i.deleted_at is null group by 1, 2, i.order_id) x;
  if msgs is not null then perform private.order_alerts(msgs); end if;
  return null;
end $$;

create or replace function private.items_changed() returns trigger language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare msgs jsonb;
begin
  select jsonb_agg(x.j) into msgs from (
    -- Ready: to the table's waiter, else whoever opened the bill, else every waiter.
    select case when r.waiter is null then jsonb_build_object('role', 'server') else jsonb_build_object('to', r.waiter) end
      || jsonb_build_object('msg', r.label || ': ' || string_agg(r.qty || '× ' || r.name, ', ' order by r.name) || ' ready') as j
    from (select n.order_id, n.qty, n.name, coalesce(t.label, n.table_id) as label,
        (select s.id from public.staff_profiles s where s.id in (t.server_id, ord.server_id) and s.deleted_at is null and not s.locked order by (s.id = t.server_id) desc nulls last limit 1) as waiter
      from new_rows n join old_rows o on o.id = n.id left join public.dining_tables t on t.id = n.table_id left join public.orders ord on ord.id = n.order_id
      where n.status = 'ready' and o.status <> 'ready' and n.deleted_at is null) r
    group by r.order_id, r.label, r.waiter
    union all
    select jsonb_build_object('role', n.station, 'msg', '✖ ' || coalesce(t.label, n.table_id) || ': ' || n.name || ' cancelled')
    from new_rows n join old_rows o on o.id = n.id left join public.dining_tables t on t.id = n.table_id
    where o.status in ('received', 'preparing') and o.deleted_at is null and (n.status = 'void' or n.deleted_at is not null)
    union all
    select jsonb_build_object('role', n.station, 'msg', '✎ ' || coalesce(t.label, n.table_id) || ': ' || n.name || ' changed (' || o.qty || ' → ' || n.qty || ')'
      || case when cardinality(n.removed) > 0 then ' · no ' || lower(array_to_string(n.removed, ', no ')) else '' end || case when n.note <> '' then ' · ' || n.note else '' end)
    from new_rows n join old_rows o on o.id = n.id left join public.dining_tables t on t.id = n.table_id
    where n.status in ('received', 'preparing') and n.deleted_at is null and (n.qty, n.note, n.removed) is distinct from (o.qty, o.note, o.removed)
  ) x;
  if msgs is not null then perform private.order_alerts(msgs); end if;
  return null;
end $$;
drop trigger if exists item_alerts_ins on public.order_items;
create trigger item_alerts_ins after insert on public.order_items referencing new table as new_rows for each statement execute function private.items_added();
drop trigger if exists item_alerts_upd on public.order_items;
create trigger item_alerts_upd after update on public.order_items referencing old table as old_rows new table as new_rows for each statement execute function private.items_changed();

-- Older apps still send their own copy of these alerts. It is dropped here, so nobody hears the same thing twice.
-- Only the exact automatic wording for a real table matches; messages people write keep an id that starts with "m".
create or replace function private.note_copy() returns trigger language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare body text := regexp_replace(new.msg, '^(⚠ Allergy note\. |✎ |✖ )', '');
begin
  if public.app_role() = '' or new.id ~ '^[am]' then return new; end if;
  if (new.msg like '⚠ Allergy note on %' and exists (select 1 from public.dining_tables t where new.msg = '⚠ Allergy note on ' || t.label))
    or (body ~ ': ([0-9]+ new (dish|drink)(es|s|\(es\)|\(s\))?|.+ ready|.+ changed \([0-9]+ → [0-9]+\).*|.+ cancelled)$'
      and exists (select 1 from public.dining_tables t where starts_with(body, t.label || ': '))) then return null; end if;
  return new;
end $$;
drop trigger if exists note_copy on public.notes;
create trigger note_copy before insert on public.notes for each row execute function private.note_copy();

-- 2. Devices that want alerts while Restobar is closed.
alter table public.devices add column if not exists p256dh text, add column if not exists auth text;
alter table public.devices drop constraint if exists devices_known_service;
-- Only the real push services, so nobody can point the server at another address.
alter table public.devices add constraint devices_known_service check (length(token) < 2000 and (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$'
  or (p256dh is not null and auth is not null and token ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/')));
create index if not exists devices_staff_idx on public.devices (staff_id);

-- A shared tablet belongs to whoever signed in last, so this replaces the earlier owner.
create or replace function public.alerts_on(p_token text, p_p256dh text, p_auth text) returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare me text := public.app_staff_id(); r public.staff_role;
begin
  select role into r from public.staff_profiles where id = me and deleted_at is null and not locked and role <> 'printer';
  if r is null then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  if p_token !~ '^Expo' and (coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{80,100}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{16,40}$') then perform public.raise_app('invalid', 'This device cannot receive alerts'); end if;
  insert into public.devices (token, staff_id, role, p256dh, auth) values (p_token, me, r, p_p256dh, p_auth)
  on conflict (token) do update set staff_id = excluded.staff_id, role = excluded.role, p256dh = excluded.p256dh, auth = excluded.auth;
  -- The ten newest devices per person.
  delete from public.devices where staff_id = me and token not in (select token from public.devices where staff_id = me order by updated_at desc limit 10);
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.alerts_off(p_token text) returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$ begin
  delete from public.devices where token = p_token and staff_id = public.app_staff_id();
  return jsonb_build_object('ok', true);
end $$;

-- 3. The queue: one row per alert and device. Saving an order never waits for a push service.
alter table public.push_queue drop constraint if exists push_queue_kind_check;
alter table public.push_queue add constraint push_queue_kind_check check (kind in ('new', 'ready', 'note'));
alter table public.push_queue add column if not exists token text, add column if not exists attempts int not null default 0,
  add column if not exists next_at timestamptz not null default now(), add column if not exists error text;
create index if not exists push_queue_due_idx on public.push_queue (next_at) where sent_at is null;
drop trigger if exists order_items_push on public.order_items;
drop function if exists public.enqueue_push();
drop function if exists public.claim_push(integer);

create table if not exists private.push_config (id boolean primary key default true check (id), vapid_public text not null, vapid_private jsonb not null,
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), url text not null, anon text not null);
alter table private.push_config enable row level security;
revoke all on private.push_config, private.cache from public, anon, authenticated;

-- The sending function makes its own keys on first use. The first ones win and stay private in the database.
create or replace function public.push_setup(p_public text, p_private jsonb, p_url text, p_anon text) returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$ begin
  if p_public is not null then
    insert into private.push_config (vapid_public, vapid_private, url, anon) values (p_public, p_private, p_url, p_anon) on conflict (id) do nothing;
  end if;
  return (select to_jsonb(c) from private.push_config c);
end $$;

-- Wakes the sender. pg_net sends after the change is committed and never holds it up.
create or replace function private.push_wake() returns void language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare c private.push_config;
begin
  select * into c from private.push_config;
  if c.url is null then return; end if;
  perform net.http_post(url := c.url || '/functions/v1/push-dispatch', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || c.anon, 'x-push-secret', c.secret), timeout_milliseconds := 30000);
end $$;

create or replace function private.notes_queue() returns trigger language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare tx text := txid_current()::text;
begin
  insert into public.push_queue (kind, payload, token)
  select 'note', jsonb_build_object('id', n.id, 'to', n.to_staff, 'msg', n.msg), d.token from new_rows n join public.devices d on d.staff_id = n.to_staff where not n.read;
  if found and current_setting('iziker.woke', true) is distinct from tx then
    perform set_config('iziker.woke', tx, true);
    perform private.push_wake();
  end if;
  return null;
exception when others then
  -- An alert must never stop an order from being saved.
  raise warning 'push queue: %', sqlerrm;
  return null;
end $$;
drop trigger if exists notes_queue on public.notes;
create trigger notes_queue after insert on public.notes referencing new table as new_rows for each statement execute function private.notes_queue();

-- Takes due alerts for 45 seconds. If the sender stops halfway, they come back and are sent again.
create or replace function public.push_take(p_limit int) returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare r jsonb;
begin
  with due as (select id from public.push_queue where sent_at is null and kind = 'note' and next_at <= now() and attempts < 6 and created_at > now() - interval '10 minutes'
      order by next_at limit least(p_limit, 200) for update skip locked),
  mine as (update public.push_queue q set attempts = q.attempts + 1, next_at = now() + interval '45 seconds' from due where q.id = due.id returning q.*)
  select jsonb_agg(jsonb_build_object('id', m.id, 'token', d.token, 'p256dh', d.p256dh, 'auth', d.auth, 'note', m.payload ->> 'id', 'msg', m.payload ->> 'msg')) into r
  from mine m join public.devices d on d.token = m.token and d.staff_id = m.payload ->> 'to'
  join public.notes n on n.id = m.payload ->> 'id' and not n.read;
  return coalesce(r, '[]'::jsonb);
end $$;
-- results: [{"id": 1, "ok": true} | {"id": 2, "gone": true} | {"id": 3, "error": "..."}]
create or replace function public.push_done(results jsonb) returns void language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$ begin
  delete from public.devices d using public.push_queue q, jsonb_array_elements(results) r(v) where (r.v ->> 'gone')::boolean and q.id = (r.v ->> 'id')::bigint and d.token = q.token;
  update public.push_queue q set sent_at = case when coalesce((r.v ->> 'ok')::boolean, false) or coalesce((r.v ->> 'gone')::boolean, false) then now() end,
    next_at = now() + make_interval(secs => 5 * power(2, q.attempts)), error = left(r.v ->> 'error', 300)
  from jsonb_array_elements(results) r(v) where q.id = (r.v ->> 'id')::bigint;
end $$;

-- Every minute: try again what did not go through, and tidy up the queue and the cache (never orders or alerts).
create or replace function private.push_tick() returns void language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$ begin
  if exists (select 1 from public.push_queue where sent_at is null and kind = 'note' and next_at <= now() and attempts < 6 and created_at > now() - interval '10 minutes') then perform private.push_wake(); end if;
  if extract(minute from now()) = 0 then
    delete from public.push_queue where created_at < now() - interval '2 days';
    delete from private.cache where at < now() - interval '2 days';
  end if;
end $$;
select cron.schedule('iziker-restobar-push', '* * * * *', 'select private.push_tick()');

do $$ declare f text; begin
  foreach f in array array['push_setup(text, jsonb, text, text)', 'push_take(int)', 'push_done(jsonb)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
  foreach f in array array['alerts_on(text, text, text)', 'alerts_off(text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
notify pgrst, 'reload schema';
