-- Checks the database rules on the local copy. Every line must say "ok"; the first failure stops the run.
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned
create or replace function pg_temp.as_user(id text, r text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'app_metadata', json_build_object('role', r, 'staff_id', id))::text, false) $$;
create or replace function pg_temp.ok(what text, yes boolean) returns text language plpgsql as $$ begin if yes is distinct from true then raise exception 'FAILED: %', what; end if; return 'ok  ' || what; end $$;
create or replace function pg_temp.fails(what text, q text, expect text) returns text language plpgsql as $$ begin
  begin execute q; exception when others then if sqlerrm ~ expect or sqlstate ~ expect then return 'ok  ' || what; end if; raise exception 'FAILED: % (%: %)', what, sqlstate, sqlerrm; end;
  raise exception 'FAILED: % was allowed', what; end $$;
create temp table seen (id text);
create temp table got (msg text, n bigint); grant all on got to authenticated;
create or replace function pg_temp.fresh() returns void language sql security definer as $$
  delete from got; insert into got select x.msg, count(*) from public.notes x where not exists (select 1 from seen s where s.id = x.id) group by 1;
  insert into seen select x.id from public.notes x where not exists (select 1 from seen s where s.id = x.id) $$;
insert into seen select id from notes;
update staff_profiles set locked = false; update staff_profiles set locked = true where id = 's6';
update dining_tables set server_id = 's3', status = 'seated' where id = 't1';
update orders set status = 'closed' where table_id = 't1' and status = 'open';
update menu_items set stock = null, sold_out = false; update menu_items set station = 'kitchen' where id in ('m1', 'm2'); update menu_items set station = 'bar' where id = 'm3';
select count(*) as kitchen from staff_profiles where role = 'kitchen' and not locked and deleted_at is null \gset
select count(*) as bar from staff_profiles where role = 'bar' and not locked and deleted_at is null \gset
select label as t from dining_tables where id = 't1' \gset

set role authenticated;
select pg_temp.as_user('s3', 'server') \g /dev/null
-- New phone app: one request.
select save_changes('[{"op":"insert","table":"orders","rows":[{"id":"oc1","table_id":"t1","status":"open","server_id":"s3"}]},
  {"op":"insert","table":"order_items","rows":[{"id":"c1","order_id":"oc1","table_id":"t1","menu_id":"m1","name":"x","qty":2,"price":0,"station":"kitchen","note":"Nut allergy","status":"received"},{"id":"c2","order_id":"oc1","table_id":"t1","menu_id":"m3","name":"x","qty":1,"price":0,"station":"bar","note":"","status":"received"}]},
  {"op":"update","table":"dining_tables","ids":["t1"],"row":{"status":"waiting"}}]', (extract(epoch from now()) * 1000)::bigint - 2000, 0) as saved \gset
select pg_temp.ok('one request saves the whole order', (:'saved'::jsonb ->> 'mine')::bigint = (:'saved'::jsonb ->> 'ver')::bigint and (select count(*) from order_items where order_id = 'oc1') = 2);
select pg_temp.ok('prices come from the menu, not from the phone', (select price from order_items where id = 'c1') = (select price from menu_items where id = 'm1'));
select pg_temp.fresh() \g /dev/null
select pg_temp.ok('each cook gets one alert, with the allergy', (select n from got where msg = '⚠ Allergy note. ' || :'t' || ': 2 new dishes') = :kitchen);
select pg_temp.ok('each bartender gets one alert', (select n from got where msg = :'t' || ': 1 new drink') = :bar);
select pg_temp.ok('nothing else was sent', (select count(*) from got) = 2);
select save_changes('[{"op":"insert","table":"order_items","rows":[{"id":"c1","order_id":"oc1","table_id":"t1","menu_id":"m1","name":"x","qty":2,"price":0,"station":"kitchen","note":"","status":"received"}]}]', 1, 0) \g /dev/null
select pg_temp.fresh() \g /dev/null
select pg_temp.ok('sending the same order again changes nothing', (select count(*) from order_items where id = 'c1') = 1 and not exists (select 1 from got));
-- Older phone app and website: they still send their own alert after saving.
insert into order_items (id, order_id, table_id, menu_id, name, qty, price, station, note, status) values ('c3', 'oc1', 't1', 'm2', 'x', 1, 0, 'kitchen', '', 'received');
insert into notes (id, to_staff, msg) values ('nold1', 's1', :'t' || ': 1 new dish'), ('nold2', 's1', :'t' || ': 1 new dish(es)'), ('nold3', 's1', '⚠ Allergy note on ' || :'t'), ('nold4', 's3', :'t' || ': Soup is ready'),
  ('nold5', 's1', '✎ ' || :'t' || ': Soup changed (1 → 2) · no onion'), ('nold6', 's1', '✖ ' || :'t' || ': Soup cancelled'), ('nold7', 's3', :'t' || ': 1× Soup ready'), ('nold8', 's2', :'t' || ': 3 new drink(s)');
select pg_temp.fresh() \g /dev/null
select pg_temp.ok('copies from older apps are dropped', (select count(*) from got) = 1 and (select n from got) = :kitchen);
insert into notes (id, to_staff, msg) values ('mhello', 's1', :'t' || ': the birthday cake is ready'), ('nhello', 's1', 'Staff meeting at 15:00');
select pg_temp.fresh() \g /dev/null
select pg_temp.ok('messages written by people arrive', (select count(*) from got) = 2);
update order_items set qty = 1, note = 'No onion' where id = 'c1';
select pg_temp.fresh() \g /dev/null
select pg_temp.ok('a change reaches the cooks', (select n from got where msg like '✎ %changed (2 → 1) · No onion') = :kitchen and (select count(*) from got) = 1);
update order_items set status = 'void' where id = 'c2';
select pg_temp.fresh() \g /dev/null
select pg_temp.ok('a cancelled drink reaches the bar', (select n from got where msg like '✖ %cancelled') = :bar and (select count(*) from got) = 1);
select pg_temp.as_user('s1', 'kitchen') \g /dev/null
update order_items set status = 'preparing' where id in ('c1', 'c3');
select pg_temp.fresh() \g /dev/null
select pg_temp.ok('starting a dish alerts nobody', not exists (select 1 from got));
update order_items set status = 'ready' where id in ('c1', 'c3');
select pg_temp.fresh() \g /dev/null
select pg_temp.ok('ready dishes reach the waiter of the table once', (select n from got where msg like '% ready') = 1 and (select count(*) from got) = 1);

-- Who may see and do what.
select pg_temp.ok('a cook only reads their own alerts', not exists (select 1 from json_array_elements(sync_delta(0, 0) -> 'notes') x where x ->> 'to' <> 's1'));
select pg_temp.ok('a cook gets no drinks and no bookings', not exists (select 1 from json_array_elements(app_changes(0, 0) -> 'items') x where x ->> 'station' <> 'kitchen') and json_array_length(app_changes(0, 0) -> 'reservations') = 0);
select pg_temp.fails('a cook cannot change prices', $$select save_changes('[{"op":"update","table":"menu_items","ids":["m1"],"row":{"price":1}}]', 1, 0)$$, 'conflict|cannot|only|42501');
select pg_temp.fails('a cook cannot open the report', 'select admin_report(current_date, current_date)', 'forbidden');
select pg_temp.fails('payments cannot be written directly', $$select save_changes('[{"op":"insert","table":"payments","rows":[{"id":"x"}]}]', 1, 0)$$, 'invalid');
select pg_temp.fails('totals cannot be written directly', $$select save_changes('[{"op":"update","table":"orders","ids":["oc1"],"row":{"total":1}}]', 1, 0)$$, 'invalid');
select pg_temp.fails('a column name cannot carry SQL', $$select save_changes('[{"op":"update","table":"orders","ids":["oc1"],"row":{"tip = 1; select 1; --":1}}]', 1, 0)$$, 'invalid');
select pg_temp.fails('a failed step undoes the whole request', $$select save_changes('[{"op":"insert","table":"notes","rows":[{"id":"mundo","to_staff":"s1","msg":"x"}]},{"op":"update","table":"orders","ids":["nope"],"row":{"tip":1}}]', 1, 0)$$, 'conflict');
select pg_temp.ok('... nothing of it was saved', not exists (select 1 from notes where id = 'mundo'));
select pg_temp.fails('staff cannot read the push queue', 'select push_take(10)', '42501');
select pg_temp.fails('staff cannot read the push keys', 'select push_setup(null, null, null, null)', '42501');
select pg_temp.fails('staff cannot read the private cache', 'select * from private.cache', '42501');
set role anon;
select pg_temp.fails('visitors cannot read anything', 'select sync_delta(0, 0)', '42501');
select pg_temp.fails('visitors cannot save anything', $$select save_changes('[]', 0, 0)$$, '42501');

-- The queue.
set role authenticated; select pg_temp.as_user('s1', 'kitchen') \g /dev/null
\set key 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'
select pg_temp.fails('only real push services are accepted', format('select alerts_on(%L, %L, %L)', 'https://evil.example/x', :'key', 'tBHItJI5svbpez7KI4CCXg'), '23514');
select pg_temp.fails('... also when written directly', format('insert into devices (token, staff_id, role, p256dh, auth) values (%L, %L, %L, %L, %L)', 'https://evil.example/fcm.googleapis.com/', 's1', 'kitchen', :'key', 'x'), '23514');
select alerts_on('https://fcm.googleapis.com/fcm/send/one', :'key', 'tBHItJI5svbpez7KI4CCXg') \g /dev/null
select alerts_on('https://web.push.apple.com/two', :'key', 'tBHItJI5svbpez7KI4CCXg') \g /dev/null
reset role; select set_config('request.jwt.claims', '', false) \g /dev/null
insert into notes (id, to_staff, msg) values ('mq1', 's1', 'Hello');
select pg_temp.ok('one queue row per device', (select count(*) from push_queue where payload ->> 'id' = 'mq1') = 2);
select push_take(10) as took \gset
select pg_temp.ok('the sender takes both', jsonb_array_length(:'took'::jsonb) = 2);
select pg_temp.ok('a second sender gets nothing', push_take(10) = '[]'::jsonb);
select push_done(jsonb_build_array(jsonb_build_object('id', (:'took'::jsonb -> 0 ->> 'id')::bigint, 'ok', true), jsonb_build_object('id', (:'took'::jsonb -> 1 ->> 'id')::bigint, 'error', 'busy'))) \g /dev/null
select pg_temp.ok('a failed alert stays in the queue', (select count(*) from push_queue where payload ->> 'id' = 'mq1' and sent_at is null and error = 'busy' and next_at > now()) = 1);
update push_queue set next_at = now() where sent_at is null;
select pg_temp.ok('... and is taken again', jsonb_array_length(push_take(10)) = 1);
update push_queue set next_at = now() where sent_at is null; update notes set read = true where id = 'mq1';
select pg_temp.ok('an alert that was already read is not pushed', push_take(10) = '[]'::jsonb);
set role authenticated; select pg_temp.as_user('s2', 'bar') \g /dev/null
select alerts_on('https://fcm.googleapis.com/fcm/send/one', :'key', 'tBHItJI5svbpez7KI4CCXg') \g /dev/null
reset role;
select pg_temp.ok('a shared tablet belongs to the last person signed in', (select staff_id from devices where token like '%/one') = 's2');

-- "Nothing changed" must never hide a change.
set role authenticated; select pg_temp.as_user('s3', 'server') \g /dev/null
update dining_tables set status = 'served' where id = 't1';
select sync_ver() as v, (extract(epoch from clock_timestamp()) * 1000)::bigint as now \gset
select pg_temp.ok('right after a change the answer is complete', (app_changes(:now - 2000, :v) ->> 'unchanged') is null);
select pg_sleep(9) \g /dev/null
select (extract(epoch from clock_timestamp()) * 1000)::bigint as now \gset
select pg_temp.ok('later it says: nothing changed', app_changes(:now - 2000, :v) ->> 'unchanged' = 'true');
reset role;
