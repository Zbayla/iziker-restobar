-- Invented data, sized like a busy place after six months: 300 staff, 100 tables, 21,600 past orders with 108,000 lines.
set session_replication_role = replica; -- no triggers while filling
insert into staff_profiles (id, name, role) select 's' || n, 'Person ' || n, (case when n % 20 = 0 then 'admin' when n % 5 = 1 then 'kitchen' when n % 5 = 2 then 'bar' else 'server' end)::staff_role from generate_series(1, 300) n;
insert into dining_tables (id, label, zone, seats, sort, status, server_id) select 't' || n, 'Table ' || n, (array['Main room','Terrace','Window','Bar'])[1 + n % 4], 2 + n % 7, n, (case when n <= 60 then 'waiting' else 'free' end)::table_status, case when n <= 60 then 's' || (3 + 5 * (n % 50)) end from generate_series(1, 100) n;
insert into menu_items (id, name, category, station, price, description, ingredients, sort) select 'm' || n, 'Dish ' || n, 'Group ' || n % 12, (case when n % 3 = 0 then 'bar' else 'kitchen' end)::station, 5 + n % 25, repeat('A short description. ', 4), array['Salt', 'Onion', 'Butter', 'Basil'], n from generate_series(1, 150) n;
insert into orders (id, table_id, server_id, status, subtotal, total, paid, payment_method, opened_at, closed_at, created_at, updated_at, tip)
  select 'h' || n, 't' || (1 + n % 100), 's' || (3 + 5 * (n % 50)), 'closed', 60, 60, 60, 'card', at, at + interval '70 min', at, at + interval '70 min', n % 9
  from (select n, now() - interval '2 hours' - (n * interval '12 min') as at from generate_series(1, 21600) n) x;
insert into order_items (id, order_id, table_id, menu_id, name, qty, price, station, status, served_by, created_at, updated_at)
  select o.id || '-' || k, o.id, o.table_id, 'm' || (1 + (k * 31 + length(o.id) * 7 + extract(epoch from o.opened_at)::bigint / 60) % 150), 'Dish ' || k, 1 + k % 2, 12, (case when k % 3 = 0 then 'bar' else 'kitchen' end)::station, 'served', o.server_id, o.opened_at, o.closed_at
  from orders o cross join generate_series(1, 5) k;
insert into payments (id, order_id, method, amount, created_at) select 'p' || id, id, 'card', total, closed_at from orders;
insert into orders (id, table_id, server_id, status, opened_at) select 'open' || n, 't' || n, 's' || (3 + 5 * (n % 50)), 'open', now() - interval '20 min' from generate_series(1, 60) n;
insert into order_items (id, order_id, table_id, menu_id, name, qty, price, station, status)
  select o.id || '-' || k, o.id, o.table_id, 'm' || k, 'Dish ' || k, 1, 12, (case when k % 3 = 0 then 'bar' else 'kitchen' end)::station, (array['received','preparing','ready','served'])[1 + k % 4]::item_status from orders o cross join generate_series(1, 6) k where o.status = 'open';
insert into guests (id, name, phone, email) select 'g' || n, 'Guest ' || n, '+36 1 555 ' || lpad(n::text, 4, '0'), 'guest' || n || '@example.com' from generate_series(1, 5000) n;
insert into reservations (id, name, phone, date, time, party, table_id, status, updated_at) select 'r' || n, 'Guest ' || n, '+36 1 555 0000', current_date - 180 + n / 30, lpad((11 + n % 12)::text, 2, '0') || ':00', 1 + n % 6, 't' || (1 + n % 100), (case when n / 30 < 180 then 'completed' else 'booked' end)::reservation_status, now() - interval '3 days' from generate_series(1, 6000) n;
insert into notes (id, to_staff, msg, read, created_at, updated_at) select 'n' || n, 's' || (1 + n % 300), 'Table ' || n % 100 || ': 2 new dishes', n % 10 <> 0, now() - n * interval '5 min', now() - n * interval '5 min' from generate_series(1, 20000) n;
insert into shifts (staff_id) select id from staff_profiles;
insert into shift_types (sort, label) values (0, 'Off'), (1, '11-19'), (2, '15-23');
insert into app_settings (id, data) values ('service', '{"timezone":"Europe/Budapest","happyHour":false}'), ('print', '{"mode":"off","via":"dialog"}');
insert into sync_state (id) values (1);
select nextval('sync_ver_seq');
set session_replication_role = origin;
analyze;
