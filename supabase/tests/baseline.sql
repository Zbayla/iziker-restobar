-- The live Restobar database as it was on 1 January 2027: structure and rules only, no data.
-- Used to build a local test copy. Never run this on the live project.
set check_function_bodies = off;
create schema if not exists private;

-- types
create type public.item_status as enum ('received','preparing','ready','served','void');
create type public.order_status as enum ('open','closed');
create type public.pay_method as enum ('card','cash');
create type public.reservation_status as enum ('booked','seated','completed','cancelled','no_show');
create type public.staff_role as enum ('admin','server','kitchen','bar','printer');
create type public.station as enum ('kitchen','bar');
create type public.table_shape as enum ('round','rect');
create type public.table_status as enum ('free','reserved','seated','ordering','waiting','served','billed','paid','dirty');

-- seqs
create sequence public.push_queue_id_seq;
create sequence public.sync_ver_seq;

-- tables
create table public.app_settings (id text not null, data jsonb default '{}'::jsonb not null, updated_at timestamp with time zone default now() not null);
create table public.devices (token text not null, staff_id text not null, role staff_role not null, updated_at timestamp with time zone default now() not null);
create table public.dining_tables (id text not null, label text not null, zone text default 'Main room'::text not null, seats integer not null, x numeric(6,2) default 0 not null, y numeric(6,2) default 0 not null, w numeric(6,2) default 20 not null, h numeric(6,2) default 14 not null, shape table_shape default 'rect'::table_shape not null, status table_status default 'free'::table_status not null, server_id text, reservation_id text, sort integer default 0 not null, deleted_at timestamp with time zone, updated_at timestamp with time zone default now() not null, rotation smallint default 0 not null);
create table public.gcal_links (reservation_id text not null, event_id text not null, conn_id uuid, synced_at timestamp with time zone default now() not null);
create table public.gcal_lock (id integer default 1 not null, until timestamp with time zone default '1970-01-01 00:00:00+00'::timestamp with time zone not null);
create table public.google_connection (id uuid default gen_random_uuid() not null, staff_id text, address text not null, refresh_token text not null, access_token text, expires_at timestamp with time zone, scopes text, connected_at timestamp with time zone default now() not null, last_sync timestamp with time zone, last_error text);
create table public.guests (id text not null, name text not null, phone text default ''::text not null, email text default ''::text not null, notes text default ''::text not null, deleted_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.idempotency (rid text not null, staff_id text not null, response jsonb not null, created_at timestamp with time zone default now() not null);
create table public.menu_items (id text not null, name text not null, category text default 'Other'::text not null, station station not null, price numeric(10,2) not null, image text default ''::text not null, description text default ''::text not null, sold_out boolean default false not null, stock integer, sort integer default 0 not null, deleted_at timestamp with time zone, updated_at timestamp with time zone default now() not null, ingredients text[] default '{}'::text[] not null);
create table public.notes (id text not null, to_staff text not null, msg text not null, read boolean default false not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.order_items (id text not null, order_id text not null, table_id text not null, menu_id text, name text not null, qty integer not null, price numeric(10,2) not null, station station not null, note text default ''::text not null, seat integer default 0 not null, status item_status default 'received'::item_status not null, edited boolean default false not null, printed boolean default false not null, served_by text, deleted_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, removed text[] default '{}'::text[] not null);
create table public.orders (id text not null, table_id text not null, server_id text, status order_status default 'open'::order_status not null, discount_pct integer default 0 not null, subtotal numeric(12,2) default 0 not null, total numeric(12,2) default 0 not null, paid numeric(12,2) default 0 not null, payment_method text, opened_at timestamp with time zone default now() not null, closed_at timestamp with time zone, deleted_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, tip numeric(10,2) default 0 not null, tip_to text default 'waiter'::text not null);
create table public.payments (id text not null, order_id text not null, method pay_method not null, amount numeric(12,2) not null, created_at timestamp with time zone default now() not null);
create table public.print_jobs (id text not null, station station not null, body text not null, printed boolean default false not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.push_queue (id bigint default nextval('push_queue_id_seq'::regclass) not null, kind text not null, payload jsonb not null, created_at timestamp with time zone default now() not null, sent_at timestamp with time zone);
create table public.rb_inbox (id uuid default gen_random_uuid() not null, external_id text not null, thread_id text, message_id text, sender_name text, sender_email text, subject text, snippet text, body text, received_at timestamp with time zone, is_read boolean default false not null, replied boolean default false not null);
create table public.rb_outbox (id uuid default gen_random_uuid() not null, reservation_id text, kind text default 'manual'::text not null, recipient text not null, subject text default ''::text not null, body text default ''::text not null, thread_id text, in_reply_to text, status text default 'queued'::text not null, error text, created_by text, created_at timestamp with time zone default now() not null, sent_at timestamp with time zone);
create table public.reservations (id text not null, guest_id text, name text not null, phone text default ''::text not null, email text default ''::text not null, date date not null, "time" text not null, party integer not null, table_id text, notes text default ''::text not null, source text default 'Phone'::text not null, status reservation_status default 'booked'::reservation_status not null, deleted_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.shift_types (sort integer not null, label text not null, updated_at timestamp with time zone default now() not null);
create table public.shifts (staff_id text not null, days smallint[] default '{0,0,0,0,0,0,0}'::smallint[] not null, updated_at timestamp with time zone default now() not null);
create table public.staff_profiles (id text not null, auth_user_id uuid, name text not null, role staff_role not null, locked boolean default false not null, deleted_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.sync_state (id integer not null, ver bigint default 1 not null);

-- cons
alter table public.order_items add constraint order_items_pkey PRIMARY KEY (id);
alter table public.payments add constraint payments_pkey PRIMARY KEY (id);
alter table public.staff_profiles add constraint staff_profiles_pkey PRIMARY KEY (id);
alter table public.devices add constraint devices_pkey PRIMARY KEY (token);
alter table public.rb_inbox add constraint rb_inbox_pkey PRIMARY KEY (id);
alter table public.rb_outbox add constraint rb_outbox_pkey PRIMARY KEY (id);
alter table public.gcal_lock add constraint gcal_lock_pkey PRIMARY KEY (id);
alter table public.dining_tables add constraint dining_tables_pkey PRIMARY KEY (id);
alter table public.gcal_links add constraint gcal_links_pkey PRIMARY KEY (reservation_id);
alter table public.google_connection add constraint google_connection_pkey PRIMARY KEY (id);
alter table public.sync_state add constraint sync_state_pkey PRIMARY KEY (id);
alter table public.idempotency add constraint idempotency_pkey PRIMARY KEY (rid);
alter table public.push_queue add constraint push_queue_pkey PRIMARY KEY (id);
alter table public.menu_items add constraint menu_items_pkey PRIMARY KEY (id);
alter table public.app_settings add constraint app_settings_pkey PRIMARY KEY (id);
alter table public.print_jobs add constraint print_jobs_pkey PRIMARY KEY (id);
alter table public.orders add constraint orders_pkey PRIMARY KEY (id);
alter table public.notes add constraint notes_pkey PRIMARY KEY (id);
alter table public.shifts add constraint shifts_pkey PRIMARY KEY (staff_id);
alter table public.shift_types add constraint shift_types_pkey PRIMARY KEY (sort);
alter table public.reservations add constraint reservations_pkey PRIMARY KEY (id);
alter table public.guests add constraint guests_pkey PRIMARY KEY (id);
alter table public.rb_inbox add constraint rb_inbox_external_id_key UNIQUE (external_id);
alter table public.staff_profiles add constraint staff_profiles_auth_user_id_key UNIQUE (auth_user_id);
alter table public.staff_profiles add constraint staff_profiles_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 80)));
alter table public.gcal_lock add constraint gcal_lock_id_check CHECK ((id = 1));
alter table public.dining_tables add constraint dining_tables_seats_check CHECK (((seats >= 1) AND (seats <= 40)));
alter table public.orders add constraint orders_tip_range CHECK (((tip >= (0)::numeric) AND (tip <= (10000)::numeric)));
alter table public.orders add constraint orders_tip_to_check CHECK ((tip_to = ANY (ARRAY['waiter'::text, 'team'::text])));
alter table public.menu_items add constraint menu_ingredients_size CHECK ((cardinality(ingredients) <= 30));
alter table public.order_items add constraint item_removed_size CHECK ((cardinality(removed) <= 30));
alter table public.dining_tables add constraint dining_tables_rotation_check CHECK (((rotation >= 0) AND (rotation < 360)));
alter table public.rb_outbox add constraint rb_outbox_kind_check CHECK ((kind = ANY (ARRAY['confirm'::text, 'remind'::text, 'cancel'::text, 'manual'::text, 'reply'::text])));
alter table public.rb_outbox add constraint rb_outbox_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'sending'::text, 'sent'::text, 'failed'::text])));
alter table public.dining_tables add constraint dining_tables_label_check CHECK (((char_length(label) >= 1) AND (char_length(label) <= 80)));
alter table public.payments add constraint payments_amount_check CHECK ((amount > (0)::numeric));
alter table public.guests add constraint guests_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 80)));
alter table public.order_items add constraint order_items_seat_check CHECK ((seat >= 0));
alter table public.reservations add constraint reservations_party_check CHECK (((party >= 1) AND (party <= 20)));
alter table public.order_items add constraint order_items_price_check CHECK ((price >= (0)::numeric));
alter table public.shift_types add constraint shift_types_sort_check CHECK ((sort >= 0));
alter table public.order_items add constraint order_items_qty_check CHECK (((qty >= 1) AND (qty <= 20)));
alter table public.shifts add constraint shifts_week CHECK ((cardinality(days) = 7));
alter table public.notes add constraint notes_msg_check CHECK (((char_length(msg) >= 1) AND (char_length(msg) <= 400)));
alter table public.orders add constraint orders_payment_method_check CHECK (((payment_method IS NULL) OR (payment_method = ANY (ARRAY['card'::text, 'cash'::text, 'split'::text]))));
alter table public.orders add constraint orders_discount_pct_check CHECK (((discount_pct >= 0) AND (discount_pct <= 50)));
alter table public.push_queue add constraint push_queue_kind_check CHECK ((kind = ANY (ARRAY['new'::text, 'ready'::text])));
alter table public.menu_items add constraint menu_items_stock_check CHECK (((stock IS NULL) OR (stock >= 0)));
alter table public.menu_items add constraint menu_items_price_check CHECK (((price >= (0)::numeric) AND (price <= (10000)::numeric)));
alter table public.sync_state add constraint sync_state_id_check CHECK ((id = 1));
alter table public.menu_items add constraint menu_items_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 120)));
alter table public.order_items add constraint order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public.payments add constraint payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public.orders add constraint orders_server_id_fkey FOREIGN KEY (server_id) REFERENCES staff_profiles(id) ON DELETE SET NULL;
alter table public.shifts add constraint shifts_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES staff_profiles(id) ON DELETE CASCADE;
alter table public.dining_tables add constraint dining_tables_server_id_fkey FOREIGN KEY (server_id) REFERENCES staff_profiles(id) ON DELETE SET NULL;
alter table public.orders add constraint orders_table_id_fkey FOREIGN KEY (table_id) REFERENCES dining_tables(id);
alter table public.reservations add constraint reservations_guest_id_fkey FOREIGN KEY (guest_id) REFERENCES guests(id) ON DELETE SET NULL;
alter table public.reservations add constraint reservations_table_id_fkey FOREIGN KEY (table_id) REFERENCES dining_tables(id);
alter table public.order_items add constraint order_items_menu_id_fkey FOREIGN KEY (menu_id) REFERENCES menu_items(id);
alter table public.staff_profiles add constraint staff_profiles_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.devices add constraint devices_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES staff_profiles(id) ON DELETE CASCADE;

-- idx
CREATE UNIQUE INDEX orders_one_open_per_table ON public.orders USING btree (table_id) WHERE ((status = 'open'::order_status) AND (deleted_at IS NULL));
CREATE INDEX orders_updated_idx ON public.orders USING btree (updated_at);
CREATE INDEX orders_closed_idx ON public.orders USING btree (updated_at DESC) WHERE (status = 'closed'::order_status);
CREATE INDEX orders_server_id_idx ON public.orders USING btree (server_id);
CREATE INDEX orders_closed_at_idx ON public.orders USING btree (closed_at) WHERE ((status = 'closed'::order_status) AND (deleted_at IS NULL));
CREATE INDEX orders_open_idx ON public.orders USING btree (opened_at) WHERE ((status = 'open'::order_status) AND (deleted_at IS NULL));
CREATE INDEX dining_tables_status_idx ON public.dining_tables USING btree (status) WHERE (deleted_at IS NULL);
CREATE INDEX dining_tables_server_id_idx ON public.dining_tables USING btree (server_id);
CREATE INDEX dining_tables_updated_idx ON public.dining_tables USING btree (updated_at);
CREATE INDEX staff_profiles_updated_idx ON public.staff_profiles USING btree (updated_at);
CREATE INDEX payments_order_idx ON public.payments USING btree (order_id);
CREATE INDEX guests_updated_idx ON public.guests USING btree (updated_at);
CREATE INDEX reservations_table_date_idx ON public.reservations USING btree (table_id, date, status) WHERE (deleted_at IS NULL);
CREATE INDEX reservations_guest_id_idx ON public.reservations USING btree (guest_id);
CREATE INDEX reservations_date_idx ON public.reservations USING btree (date) WHERE (deleted_at IS NULL);
CREATE INDEX reservations_updated_idx ON public.reservations USING btree (updated_at);
CREATE INDEX menu_items_station_idx ON public.menu_items USING btree (station) WHERE (deleted_at IS NULL);
CREATE INDEX menu_items_updated_idx ON public.menu_items USING btree (updated_at);
CREATE INDEX order_items_order_idx ON public.order_items USING btree (order_id);
CREATE INDEX order_items_station_status_idx ON public.order_items USING btree (station, status);
CREATE INDEX order_items_updated_idx ON public.order_items USING btree (updated_at);
CREATE INDEX order_items_menu_id_idx ON public.order_items USING btree (menu_id);
CREATE INDEX order_items_served_upd_idx ON public.order_items USING btree (updated_at) WHERE ((status = 'served'::item_status) AND (deleted_at IS NULL));
CREATE INDEX push_queue_unsent_idx ON public.push_queue USING btree (created_at) WHERE (sent_at IS NULL);
CREATE INDEX devices_staff_idx ON public.devices USING btree (staff_id);
CREATE INDEX notes_to_idx ON public.notes USING btree (to_staff, created_at DESC);
CREATE INDEX notes_updated_idx ON public.notes USING btree (updated_at);
CREATE INDEX print_jobs_unprinted_idx ON public.print_jobs USING btree (created_at) WHERE (printed = false);
CREATE INDEX print_jobs_updated_idx ON public.print_jobs USING btree (updated_at);
CREATE UNIQUE INDEX rb_outbox_auto_once ON public.rb_outbox USING btree (reservation_id, kind) WHERE (kind = ANY (ARRAY['confirm'::text, 'remind'::text, 'cancel'::text]));
CREATE INDEX rb_outbox_status ON public.rb_outbox USING btree (status, created_at);
CREATE INDEX rb_inbox_recv ON public.rb_inbox USING btree (received_at DESC);

-- funcs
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
CREATE OR REPLACE FUNCTION public.raise_app(code text, message text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  raise exception '%|%', code, message using errcode = 'P0001';
end $function$
;
CREATE OR REPLACE FUNCTION public.app_role()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')
$function$
;
CREATE OR REPLACE FUNCTION public.app_staff_id()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'staff_id', '')
$function$
;
CREATE OR REPLACE FUNCTION public.is_role(VARIADIC roles text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select public.app_role() = any (roles)
$function$
;
CREATE OR REPLACE FUNCTION public.ms(t timestamp with time zone)
 RETURNS bigint
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select case when t is null then null else (extract(epoch from t) * 1000)::bigint end
$function$
;
CREATE OR REPLACE FUNCTION public.service_tz()
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  return coalesce((select data ->> 'timezone' from public.app_settings where id = 'service'), 'Europe/Budapest');
end $function$
;
CREATE OR REPLACE FUNCTION public.service_today()
 RETURNS date
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select (now() at time zone public.service_tz())::date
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
CREATE OR REPLACE FUNCTION public.create_reservation(p_r jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  role text := public.app_role();
  me text := public.app_staff_id();
  cached jsonb;
  name text := btrim(coalesce(p_r ->> 'name', ''));
  party int := floor(coalesce((p_r ->> 'party')::numeric, 0));
  d text := coalesce(p_r ->> 'date', '');
  tm text := coalesce(p_r ->> 'time', '');
  email text := btrim(coalesce(p_r ->> 'email', ''));
  open_t text := coalesce((select data ->> 'open' from public.app_settings where id = 'service'), '11:00');
  last_t text := coalesce((select data ->> 'last' from public.app_settings where id = 'service'), '23:30');
  hold int := coalesce((select (data ->> 'holdMinutes')::int from public.app_settings where id = 'service'), 120);
  mins int;
  t public.dining_tables%rowtype;
  clash public.reservations%rowtype;
  rid text;
  table_ids text[] := '{}';
  now_min int;
  result jsonb;
begin
  if role not in ('admin', 'server') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  if coalesce(p_rid, '') <> '' then
    select response into cached from public.idempotency where rid = p_rid and staff_id = me;
    if cached is not null then return cached; end if;
  end if;
  if char_length(name) < 2 then perform public.raise_app('invalid', 'Enter the guest name'); end if;
  if party < 1 or party > 20 then perform public.raise_app('invalid', 'Party size must be 1 to 20'); end if;
  if d !~ '^\d{4}-\d{2}-\d{2}$' or d::date < public.service_today() then
    perform public.raise_app('invalid', 'Pick today or a future date');
  end if;
  if tm !~ '^([01]\d|2[0-3]):[0-5]\d$' or tm < open_t or tm > last_t then
    perform public.raise_app('invalid', 'Choose a time between ' || open_t || ' and ' || last_t);
  end if;
  if email <> '' and email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    perform public.raise_app('invalid', 'That email does not look right');
  end if;
  if char_length(btrim(coalesce(p_r ->> 'phone', ''))) < 6 then
    perform public.raise_app('invalid', 'Enter a phone number');
  end if;
  mins := substring(tm, 1, 2)::int * 60 + substring(tm, 4, 2)::int;
  if coalesce(p_r ->> 'tableId', '') <> '' then
    select * into t from public.dining_tables where id = p_r ->> 'tableId' and deleted_at is null;
    if not found then perform public.raise_app('not_found', 'Table not found'); end if;
    if t.seats < party then perform public.raise_app('invalid', t.label || ' seats ' || t.seats || ', not ' || party); end if;
    select * into clash from public.reservations r
      where r.table_id = t.id and r.date = d::date and r.status = 'booked' and r.deleted_at is null
        and abs((substring(r.time, 1, 2)::int * 60 + substring(r.time, 4, 2)::int) - mins) < hold
      limit 1;
    if found then perform public.raise_app('conflict', t.label || ' is already booked around ' || clash.time); end if;
  end if;
  rid := 'r' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  insert into public.reservations (id, name, phone, email, date, time, party, table_id, notes, source, status)
  values (
    rid, left(name, 80), left(coalesce(p_r ->> 'phone', ''), 30), left(email, 80), d::date, tm, party,
    nullif(p_r ->> 'tableId', ''), left(coalesce(p_r ->> 'notes', ''), 200),
    case when coalesce(p_r ->> 'src', p_r ->> 'source', 'Phone') in ('Phone', 'Instagram', 'Email', 'Website')
         then coalesce(p_r ->> 'src', p_r ->> 'source', 'Phone') else 'Phone' end,
    'booked'
  );
  if t.id is not null and d::date = public.service_today() and t.status = 'free' then
    now_min := extract(hour from (now() at time zone public.service_tz()))::int * 60
             + extract(minute from (now() at time zone public.service_tz()))::int;
    if mins - now_min <= 60 then
      update public.dining_tables set status = 'reserved', reservation_id = rid where id = t.id;
      table_ids := array[t.id];
    end if;
  end if;
  result := public.wrap_changes(jsonb_build_object('reservationId', rid), null, null, table_ids, null, array[rid]);
  if coalesce(p_rid, '') <> '' then
    insert into public.idempotency (rid, staff_id, response) values (p_rid, me, result);
  end if;
  return result;
end $function$
;
CREATE OR REPLACE FUNCTION private.post_restobar_hook(payload jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  s text;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'restobar_webhook_secret' limit 1;
  if s is null then return null; end if;
  return net.http_post(
    url := 'https://restobar.iziker.com/hooks/restobar',
    body := payload,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-iziker-webhook-secret', s),
    timeout_milliseconds := 5000
  );
end $function$
;
CREATE OR REPLACE FUNCTION private.restobar_hook_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  perform private.post_restobar_hook(jsonb_build_object(
    'type', tg_op,
    'table', tg_table_name,
    'schema', tg_table_schema,
    'record', to_jsonb(new),
    'old_record', case when tg_op = 'UPDATE' then to_jsonb(old) else null end
  ));
  return new;
exception when others then
  raise warning 'restobar hook failed: %', sqlerrm;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION private.send_restobar_daily()
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  stats jsonb;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  stats := public.dashboard_stats();
  return private.post_restobar_hook(jsonb_build_object('type', 'DAILY_SUMMARY', 'stats', stats));
end $function$
;
CREATE OR REPLACE FUNCTION public.menu_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  if current_setting('iziker.internal', true) = 'stock' then
    return new;
  end if;
  -- Migrations and the SQL editor run as the database owner, with no staff JWT.
  if public.app_role() = '' then
    return new;
  end if;
  if tg_op = 'INSERT' or new.price is distinct from old.price then
    if new.price < 0 or new.price > 10000 then
      perform public.raise_app('invalid', 'Price must be between 0 and 10000');
    end if;
  end if;
  new.ingredients = coalesce((select array_agg(left(trim(x), 40)) from unnest(new.ingredients) x where trim(x) <> ''), '{}');
  if public.app_role() = 'admin' then
    return new;
  end if;
  if tg_op = 'UPDATE' and public.app_role() in ('kitchen', 'bar') then
    if old.station::text <> public.app_role() then
      perform public.raise_app('forbidden', 'That item belongs to the ' || old.station);
    end if;
    if new.name is distinct from old.name
       or new.price is distinct from old.price
       or new.category is distinct from old.category
       or new.station is distinct from old.station
       or new.description is distinct from old.description
       or new.image is distinct from old.image
       or new.ingredients is distinct from old.ingredients
       or new.sort is distinct from old.sort
       or new.deleted_at is distinct from old.deleted_at then
      perform public.raise_app('forbidden', 'You can only change availability');
    end if;
    return new;
  end if;
  perform public.raise_app('forbidden', 'Your role cannot do this');
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.recalc_order(p_order_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  cents bigint;
  disc int;
  total_cents bigint;
begin
  select coalesce(sum(round(price * 100)::bigint * qty), 0) into cents
  from public.order_items
  where order_id = p_order_id and status <> 'void' and deleted_at is null;
  select discount_pct into disc from public.orders where id = p_order_id;
  total_cents := round(cents * (100 - coalesce(disc, 0)) / 100.0)::bigint;
  perform set_config('iziker.internal', 'totals', true);
  update public.orders set
    subtotal = cents / 100.0,
    total = total_cents / 100.0,
    updated_at = now()
  where id = p_order_id;
  perform set_config('iziker.internal', '', true);
end $function$
;
CREATE OR REPLACE FUNCTION public.table_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  open_bill boolean;
begin
  if public.app_role() = '' then
    return new;
  end if;
  if new.server_id = '' then new.server_id = null; end if;
  if tg_op = 'UPDATE' and public.app_role() in ('kitchen', 'bar') then
    if new.label is distinct from old.label or new.zone is distinct from old.zone
       or new.seats is distinct from old.seats or new.x is distinct from old.x
       or new.y is distinct from old.y or new.w is distinct from old.w
       or new.h is distinct from old.h or new.shape is distinct from old.shape
       or new.rotation is distinct from old.rotation
       or new.server_id is distinct from old.server_id
       or new.reservation_id is distinct from old.reservation_id
       or new.sort is distinct from old.sort
       or new.deleted_at is distinct from old.deleted_at then
      perform public.raise_app('forbidden', 'You can only update the table status');
    end if;
    if new.status is distinct from old.status and new.status in ('free', 'dirty', 'paid', 'reserved') then
      perform public.raise_app('forbidden', 'Your role cannot do this');
    end if;
  end if;
  if public.app_role() <> 'admin' and (tg_op = 'INSERT' or new.label is distinct from old.label or new.zone is distinct from old.zone
       or new.seats is distinct from old.seats or new.x is distinct from old.x or new.y is distinct from old.y
       or new.w is distinct from old.w or new.h is distinct from old.h or new.shape is distinct from old.shape
       or new.rotation is distinct from old.rotation
       or new.sort is distinct from old.sort) then
    perform public.raise_app('forbidden', 'Only an admin can change the floor layout');
  end if;
  if tg_op = 'UPDATE' and new.deleted_at is distinct from old.deleted_at and public.app_role() <> 'admin' then
    perform public.raise_app('forbidden', 'Your role cannot do this');
  end if;
  if new.server_id is not null and (tg_op = 'INSERT' or new.server_id is distinct from old.server_id) then
    if not exists (
      select 1 from public.staff_profiles s
      where s.id = new.server_id and s.role in ('server', 'admin') and s.deleted_at is null and not s.locked
    ) then
      perform public.raise_app('invalid', 'Pick a waiter');
    end if;
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('free', 'dirty') then
    select exists (
      select 1 from public.orders o
      where o.table_id = new.id and o.status = 'open' and o.deleted_at is null
    ) into open_bill;
    if open_bill then
      perform public.raise_app('conflict', 'Close the open order before changing this table');
    end if;
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.wrap_changes(extra jsonb, p_orders text[], p_items text[], p_tables text[], p_menu text[], p_res text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v bigint;
begin
  v := public.sync_ver();
  return jsonb_strip_nulls(coalesce(extra, '{}'::jsonb)) || jsonb_build_object(
    'ok', true,
    'ver', v,
    'now', (extract(epoch from clock_timestamp()) * 1000)::bigint,
    'changes', jsonb_build_object(
      'tables', coalesce((select jsonb_agg(public.table_json(t) order by t.sort, t.id) from public.dining_tables t where t.id = any (coalesce(p_tables, '{}'))), '[]'::jsonb),
      'menu', coalesce((select jsonb_agg(public.menu_json(m) order by m.sort, m.id) from public.menu_items m where m.id = any (coalesce(p_menu, '{}'))), '[]'::jsonb),
      'orders', coalesce((select jsonb_agg(public.order_json(o)) from public.orders o where o.id = any (coalesce(p_orders, '{}'))), '[]'::jsonb),
      'items', coalesce((select jsonb_agg(public.item_json(i) order by i.created_at) from public.order_items i where i.id = any (coalesce(p_items, '{}'))), '[]'::jsonb),
      'reservations', coalesce((select jsonb_agg(public.reservation_json(r)) from public.reservations r where r.id = any (coalesce(p_res, '{}'))), '[]'::jsonb)
    )
  );
end $function$
;
CREATE OR REPLACE FUNCTION public.item_recalc()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  perform public.recalc_order(coalesce(new.order_id, old.order_id));
  return null;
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
CREATE OR REPLACE FUNCTION public.adjust_stock(p_menu_id text, p_delta integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  cur int;
  tracked boolean;
  name text;
  out_flag boolean;
begin
  if p_menu_id is null or p_delta = 0 then return; end if;
  select stock, stock is not null, menu_items.name, sold_out
    into cur, tracked, name, out_flag
  from public.menu_items where id = p_menu_id for update;
  if not found then perform public.raise_app('not_found', 'Unknown menu item'); end if;
  if p_delta > 0 and out_flag then
    perform public.raise_app('sold_out', name || ' is sold out');
  end if;
  if not tracked then return; end if;
  if cur - p_delta < 0 then
    perform public.raise_app('sold_out', name || ' is sold out');
  end if;
  perform set_config('iziker.internal', 'stock', true);
  update public.menu_items set
    stock = cur - p_delta,
    sold_out = case
      when cur - p_delta <= 0 then true
      when cur <= 0 and cur - p_delta > 0 then false
      else sold_out
    end
  where id = p_menu_id;
  perform set_config('iziker.internal', '', true);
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
CREATE OR REPLACE FUNCTION public.order_payments()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  paid_cents bigint;
  due_cents bigint;
begin
  if new.status = 'closed' and old.status = 'open' then
    select coalesce(sum(round(amount * 100)::bigint), 0) into paid_cents from public.payments where order_id = new.id;
    due_cents := round(new.total * 100)::bigint;
    if paid_cents = 0 and due_cents = 0 then
      return null;
    end if;
    if paid_cents = 0 then
      insert into public.payments (id, order_id, method, amount)
      values (
        'p' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
        new.id,
        case when new.payment_method = 'cash' then 'cash'::public.pay_method else 'card'::public.pay_method end,
        new.total
      );
    elsif paid_cents <> due_cents then
      perform public.raise_app('invalid', 'Payments add up to ' || trim(to_char(paid_cents / 100.0, 'FM999999990.00')) || ' but the bill is ' || trim(to_char(due_cents / 100.0, 'FM999999990.00')));
    end if;
  end if;
  return null;
end $function$
;
CREATE OR REPLACE FUNCTION public.note_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  if public.app_role() <> 'admin'
     and (new.msg is distinct from old.msg or new.to_staff is distinct from old.to_staff) then
    perform public.raise_app('forbidden', 'Your role cannot do this');
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.print_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  if public.app_role() = 'printer'
     and (new.body is distinct from old.body or new.station is distinct from old.station or new.id is distinct from old.id) then
    perform public.raise_app('forbidden', 'Your role cannot do this');
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.assert_transition(from_status item_status, to_status item_status, item_station station)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  role text := public.app_role();
  steps text[] := array['received', 'preparing', 'ready', 'served'];
begin
  if from_status is not distinct from to_status then return; end if;
  if from_status in ('void', 'served') then
    perform public.raise_app('conflict', 'This item is already finished');
  end if;
  if role in ('kitchen', 'bar') then
    if item_station::text <> role then
      perform public.raise_app('forbidden', 'That item belongs to the ' || item_station);
    end if;
    if to_status = 'served' or to_status = 'void'
       or array_position(steps, to_status::text) is distinct from array_position(steps, from_status::text) + 1 then
      perform public.raise_app('invalid', 'Move orders forward one step at a time');
    end if;
    return;
  end if;
  if role = 'server' then
    if (from_status = 'ready' and to_status = 'served')
       or (from_status in ('received', 'preparing') and to_status = 'void') then
      return;
    end if;
    perform public.raise_app('forbidden', 'Servers can serve ready items or cancel new ones');
  end if;
  if role = 'admin' then return; end if;
  perform public.raise_app('forbidden', 'Your role cannot do this');
end $function$
;
CREATE OR REPLACE FUNCTION public.prune_old()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  delete from public.print_jobs where created_at < now() - interval '2 days';
  delete from public.notes where created_at < now() - interval '2 days';
  delete from public.push_queue where created_at < now() - interval '2 days';
  delete from public.idempotency where created_at < now() - interval '2 days';
  delete from public.payments p using public.orders o
    where p.order_id = o.id and o.status = 'closed' and o.updated_at < now() - interval '180 days';
  delete from public.order_items i using public.orders o
    where i.order_id = o.id and o.status = 'closed' and o.updated_at < now() - interval '180 days';
  delete from public.orders where status = 'closed' and updated_at < now() - interval '180 days';
  delete from public.menu_items where deleted_at is not null and deleted_at < now() - interval '7 days';
  delete from public.dining_tables where deleted_at is not null and deleted_at < now() - interval '7 days';
  delete from public.reservations where deleted_at is not null and deleted_at < now() - interval '7 days';
  delete from public.guests where deleted_at is not null and deleted_at < now() - interval '7 days';
end $function$
;
CREATE OR REPLACE FUNCTION public.order_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  cents bigint;
  unfinished boolean;
begin
  if current_setting('iziker.internal', true) = 'totals' then
    return new;
  end if;
  if public.app_role() = '' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.server_id is null then new.server_id = nullif(public.app_staff_id(), ''); end if;
    if exists (
      select 1 from public.orders o
      where o.table_id = new.table_id and o.status = 'open' and o.deleted_at is null and o.id <> new.id
    ) then
      perform public.raise_app('conflict', 'This table already has an open bill');
    end if;
    return new;
  end if;

  new.table_id = old.table_id;
  new.created_at = old.created_at;
  new.opened_at = old.opened_at;
  if public.app_role() <> 'admin' then
    new.server_id = old.server_id;
  end if;

  if new.discount_pct is distinct from old.discount_pct then
    if public.app_role() = 'server' and new.discount_pct > 20 then
      perform public.raise_app('forbidden', 'Ask an admin for a discount over 20%');
    end if;
    if public.app_role() not in ('admin', 'server') then
      perform public.raise_app('forbidden', 'Your role cannot do this');
    end if;
  end if;

  if new.tip is distinct from old.tip or new.tip_to is distinct from old.tip_to then
    if public.app_role() not in ('admin', 'server') then
      perform public.raise_app('forbidden', 'Your role cannot do this');
    end if;
    if old.status <> 'open' and public.app_role() <> 'admin' then
      perform public.raise_app('conflict', 'This bill is already closed');
    end if;
    new.tip = round(greatest(0, coalesce(new.tip, 0)), 2);
  end if;

  select coalesce(sum(round(price * 100)::bigint * qty), 0) into cents
  from public.order_items
  where order_id = new.id and status <> 'void' and deleted_at is null;
  new.subtotal = cents / 100.0;
  new.total = round(cents * (100 - new.discount_pct) / 100.0)::bigint / 100.0;

  if new.status = 'closed' and old.status = 'open' then
    select exists (
      select 1 from public.order_items i
      where i.order_id = new.id and i.deleted_at is null and i.status in ('received', 'preparing', 'ready')
    ) into unfinished;
    if unfinished then
      perform public.raise_app('conflict', 'Some items are not served yet');
    end if;
    new.closed_at = now();
    new.paid = new.total;
    if new.payment_method is null then new.payment_method = 'card'; end if;
  end if;
  if old.status = 'closed' and new.status = 'open' then
    perform public.raise_app('conflict', 'This order is already closed');
  end if;
  return new;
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
CREATE OR REPLACE FUNCTION public.public_staff()
 RETURNS TABLE(id text, name text, role text, off boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select s.id, s.name, s.role::text, s.locked
  from public.staff_profiles s
  where s.deleted_at is null and s.role <> 'printer'
  order by s.name
$function$
;
CREATE OR REPLACE FUNCTION public.set_items_status(p_ids text[], p_status text, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  role text := public.app_role();
  me text := public.app_staff_id();
  cached jsonb;
  i public.order_items%rowtype;
  item_id text;
  n int := 0;
  orders text[] := '{}';
  result jsonb;
begin
  if role not in ('admin', 'server', 'kitchen', 'bar') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  if coalesce(p_rid, '') <> '' then
    select response into cached from public.idempotency where rid = p_rid and staff_id = me;
    if cached is not null then return cached; end if;
  end if;
  if p_ids is null or cardinality(p_ids) < 1 or cardinality(p_ids) > 60
     or p_status not in ('received', 'preparing', 'ready', 'served', 'void') then
    perform public.raise_app('invalid', 'Bad request');
  end if;
  foreach item_id in array p_ids loop
    select * into i from public.order_items where order_items.id = item_id for update;
    if not found then perform public.raise_app('not_found', 'Item not found'); end if;
    perform public.assert_transition(i.status, p_status::public.item_status, i.station);
    n := n + 1;
  end loop;
  update public.order_items set
    status = p_status::public.item_status,
    served_by = case when p_status = 'served' then me else served_by end
  where id = any (p_ids);
  select coalesce(array_agg(distinct order_id), '{}') into orders from public.order_items where id = any (p_ids);
  result := public.wrap_changes('{}'::jsonb, orders, p_ids, null, null, null);
  if coalesce(p_rid, '') <> '' then
    insert into public.idempotency (rid, staff_id, response) values (p_rid, me, result);
  end if;
  return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.register_device(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  role text := public.app_role();
  me text := public.app_staff_id();
begin
  if role not in ('admin', 'server', 'kitchen', 'bar') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  if p_token !~ '^Expo(nent)?PushToken\[.+\]$' then perform public.raise_app('invalid', 'Bad push token'); end if;
  insert into public.devices (token, staff_id, role) values (p_token, me, role::public.staff_role)
  on conflict (token) do update set staff_id = excluded.staff_id, role = excluded.role, updated_at = now();
  return jsonb_build_object('ok', true);
end $function$
;
CREATE OR REPLACE FUNCTION public.set_table(p_table_id text, p_status text, p_server_id text, p_set_server boolean, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  role text := public.app_role();
  me text := public.app_staff_id();
  cached jsonb;
  result jsonb;
begin
  if role not in ('admin', 'server', 'kitchen', 'bar') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  if coalesce(p_rid, '') <> '' then
    select response into cached from public.idempotency where rid = p_rid and staff_id = me;
    if cached is not null then return cached; end if;
  end if;
  if p_status is not null and p_status not in ('free', 'reserved', 'seated', 'ordering', 'waiting', 'served', 'billed', 'paid', 'dirty') then
    perform public.raise_app('invalid', 'Bad status');
  end if;
  update public.dining_tables set
    status = coalesce(p_status::public.table_status, status),
    server_id = case
      when coalesce(p_set_server, false) and p_status = 'free' then null
      when coalesce(p_set_server, false) then nullif(p_server_id, '')
      when p_status = 'free' then null
      else server_id end,
    reservation_id = case when p_status = 'free' then null else reservation_id end
  where id = p_table_id and deleted_at is null;
  if not found then perform public.raise_app('not_found', 'Table not found'); end if;
  result := public.wrap_changes('{}'::jsonb, null, null, array[p_table_id], null, null);
  if coalesce(p_rid, '') <> '' then
    insert into public.idempotency (rid, staff_id, response) values (p_rid, me, result);
  end if;
  return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.set_reservation_status(p_id text, p_status text, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  role text := public.app_role();
  me text := public.app_staff_id();
  cached jsonb;
  r public.reservations%rowtype;
  table_ids text[] := '{}';
  result jsonb;
begin
  if role not in ('admin', 'server') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  if coalesce(p_rid, '') <> '' then
    select response into cached from public.idempotency where rid = p_rid and staff_id = me;
    if cached is not null then return cached; end if;
  end if;
  if p_status not in ('booked', 'seated', 'completed', 'cancelled', 'no_show') then
    perform public.raise_app('invalid', 'Bad status');
  end if;
  select * into r from public.reservations where id = p_id and deleted_at is null for update;
  if not found then perform public.raise_app('not_found', 'Reservation not found'); end if;
  update public.reservations set status = p_status::public.reservation_status where id = r.id;
  if r.table_id is not null then
    if p_status = 'seated' then
      update public.dining_tables set status = 'seated', server_id = coalesce(server_id, me) where id = r.table_id;
      table_ids := array[r.table_id];
    elsif p_status in ('cancelled', 'no_show') then
      update public.dining_tables set status = 'free', reservation_id = null
      where id = r.table_id and status = 'reserved' and reservation_id = r.id;
      if found then table_ids := array[r.table_id]; end if;
    end if;
  end if;
  result := public.wrap_changes('{}'::jsonb, null, null, table_ids, null, array[r.id]);
  if coalesce(p_rid, '') <> '' then
    insert into public.idempotency (rid, staff_id, response) values (p_rid, me, result);
  end if;
  return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.pay_order(p_order_id text, p_payments jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  role text := public.app_role();
  me text := public.app_staff_id();
  cached jsonb;
  o public.orders%rowtype;
  p jsonb;
  cents bigint := 0;
  due bigint;
  methods text[] := '{}';
  method text;
  result jsonb;
begin
  if role not in ('admin', 'server') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  if coalesce(p_rid, '') <> '' then
    select response into cached from public.idempotency where rid = p_rid and staff_id = me;
    if cached is not null then return cached; end if;
  end if;
  select * into o from public.orders where id = p_order_id and deleted_at is null for update;
  if not found then perform public.raise_app('not_found', 'Order not found'); end if;
  if o.status <> 'open' then perform public.raise_app('conflict', 'This order is already closed'); end if;
  perform public.recalc_order(o.id);
  select * into o from public.orders where id = p_order_id;
  if p_payments is null or jsonb_typeof(p_payments) <> 'array' or jsonb_array_length(p_payments) < 1 or jsonb_array_length(p_payments) > 20 then
    perform public.raise_app('invalid', 'Add at least one payment');
  end if;
  for p in select value from jsonb_array_elements(p_payments) loop
    if (p ->> 'method') not in ('card', 'cash') or coalesce((p ->> 'amount')::numeric, 0) <= 0 then
      perform public.raise_app('invalid', 'Bad payment');
    end if;
    cents := cents + round((p ->> 'amount')::numeric * 100)::bigint;
    methods := methods || (p ->> 'method');
  end loop;
  due := round(o.total * 100)::bigint;
  if cents <> due then
    perform public.raise_app('invalid', 'Payments add up to ' || trim(to_char(cents / 100.0, '999999990.00')) || ' but the bill is ' || trim(to_char(due / 100.0, '999999990.00')));
  end if;
  for p in select value from jsonb_array_elements(p_payments) loop
    insert into public.payments (id, order_id, method, amount) values (
      'p' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
      o.id, (p ->> 'method')::public.pay_method, round((p ->> 'amount')::numeric, 2)
    );
  end loop;
  select case when count(distinct m) = 1 then min(m) else 'split' end into method from unnest(methods) m;
  update public.orders set status = 'closed', payment_method = method where id = o.id;
  update public.dining_tables set status = 'dirty', reservation_id = null where id = o.table_id;
  result := public.wrap_changes('{}'::jsonb, array[o.id], null, array[o.table_id], null, null);
  if coalesce(p_rid, '') <> '' then
    insert into public.idempotency (rid, staff_id, response) values (p_rid, me, result);
  end if;
  return result;
end $function$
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
CREATE OR REPLACE FUNCTION public.sync_ver()
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$ select last_value from public.sync_ver_seq $function$
;
CREATE OR REPLACE FUNCTION public.item_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  m public.menu_items%rowtype;
  hh boolean;
  tbl public.table_status;
  ord public.order_status;
begin
  if public.app_role() = '' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    select * into m from public.menu_items where id = new.menu_id and deleted_at is null;
    if not found then perform public.raise_app('not_found', 'Unknown menu item'); end if;
    if m.sold_out then perform public.raise_app('sold_out', m.name || ' is sold out'); end if;
    if new.qty < 1 or new.qty > 20 then perform public.raise_app('invalid', 'Quantity must be 1 to 20'); end if;
    select status into tbl from public.dining_tables where id = new.table_id and deleted_at is null;
    if not found then perform public.raise_app('not_found', 'Table not found'); end if;
    if tbl = 'dirty' then perform public.raise_app('conflict', 'This table needs cleaning first'); end if;
    select status into ord from public.orders where id = new.order_id and deleted_at is null;
    if not found then perform public.raise_app('not_found', 'Order not found'); end if;
    if ord <> 'open' then perform public.raise_app('conflict', 'This order is already closed'); end if;
    new.name = m.name;
    new.station = m.station;
    new.note = left(coalesce(new.note, ''), 120);
    new.removed = coalesce((select array_agg(distinct x) from unnest(new.removed) x where x = any(m.ingredients)), '{}');
    new.status = 'received';
    select coalesce((data ->> 'happyHour')::boolean, false) into hh from public.app_settings where id = 'service';
    if coalesce(hh, false) and m.station = 'bar' then
      new.price = round(m.price * 0.8, 2);
    else
      new.price = m.price;
    end if;
    perform public.adjust_stock(m.id, new.qty);
    return new;
  end if;

  -- Updates: identity of the line is fixed. Price is the price it was sent at.
  new.order_id = old.order_id;
  new.table_id = old.table_id;
  new.menu_id = old.menu_id;
  new.name = old.name;
  new.station = old.station;
  new.price = old.price;
  new.created_at = old.created_at;
  new.note = left(coalesce(new.note, ''), 120);

  if new.deleted_at is distinct from old.deleted_at and public.app_role() <> 'admin' then
    perform public.raise_app('forbidden', 'Your role cannot do this');
  end if;

  perform public.assert_transition(old.status, new.status, old.station);

  if new.removed is distinct from old.removed then
    new.removed = coalesce((select array_agg(distinct x) from unnest(new.removed) x
      where x = any((select ingredients from public.menu_items where id = old.menu_id))), '{}');
  end if;
  if new.qty is distinct from old.qty or new.note is distinct from old.note or new.removed is distinct from old.removed then
    if public.app_role() not in ('admin', 'server') then
      perform public.raise_app('forbidden', 'You can only change status');
    end if;
    if old.status not in ('received', 'preparing') then
      perform public.raise_app('conflict', 'This item can no longer be edited');
    end if;
    if old.status = 'preparing' and new.qty > old.qty then
      perform public.raise_app('invalid', 'You can only reduce an item that is already being prepared');
    end if;
    new.edited = true;
  end if;

  if public.app_role() in ('kitchen', 'bar') then
    if new.qty is distinct from old.qty or new.note is distinct from old.note
       or new.removed is distinct from old.removed
       or new.seat is distinct from old.seat or new.edited is distinct from old.edited
       or new.served_by is distinct from old.served_by or new.printed is distinct from old.printed
       or new.deleted_at is distinct from old.deleted_at then
      -- printed may be set by the station that owns the ticket
      if not (new.printed is distinct from old.printed
              and new.qty is not distinct from old.qty
              and new.note is not distinct from old.note
              and new.seat is not distinct from old.seat
              and new.served_by is not distinct from old.served_by
              and new.deleted_at is not distinct from old.deleted_at) then
        perform public.raise_app('forbidden', 'You can only change status');
      end if;
    end if;
  end if;

  if new.status = 'void' and old.status <> 'void' then
    perform public.adjust_stock(old.menu_id, -old.qty);
  elsif new.status <> 'void' and old.status <> 'void' and new.qty <> old.qty then
    perform public.adjust_stock(old.menu_id, new.qty - old.qty);
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.update_menu(p_id text, p_patch jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  role text := public.app_role();
  me text := public.app_staff_id();
  cached jsonb;
  m public.menu_items%rowtype;
  k text;
  result jsonb;
begin
  if role not in ('admin', 'kitchen', 'bar') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  if coalesce(p_rid, '') <> '' then
    select response into cached from public.idempotency where rid = p_rid and staff_id = me;
    if cached is not null then return cached; end if;
  end if;
  select * into m from public.menu_items where id = p_id and deleted_at is null for update;
  if not found then perform public.raise_app('not_found', 'Menu item not found'); end if;
  if role <> 'admin' then
    if m.station::text <> role then perform public.raise_app('forbidden', 'That item belongs to the ' || m.station); end if;
    for k in select jsonb_object_keys(coalesce(p_patch, '{}'::jsonb)) loop
      if k <> 'soldOut' then perform public.raise_app('forbidden', 'You can only change availability'); end if;
    end loop;
  end if;
  if p_patch ? 'price' then
    if (p_patch ->> 'price')::numeric < 0 or (p_patch ->> 'price')::numeric > 10000 then
      perform public.raise_app('invalid', 'Price must be between 0 and 10000');
    end if;
  end if;
  if p_patch ? 'station' and (p_patch ->> 'station') not in ('kitchen', 'bar') then
    perform public.raise_app('invalid', 'Station must be kitchen or bar');
  end if;
  update public.menu_items set
    price = case when p_patch ? 'price' then round((p_patch ->> 'price')::numeric, 2) else price end,
    sold_out = case when p_patch ? 'soldOut' then (p_patch ->> 'soldOut')::boolean else sold_out end,
    name = case when p_patch ? 'name' then left(p_patch ->> 'name', 120) else name end,
    category = case when p_patch ? 'category' then left(p_patch ->> 'category', 80) else category end,
    image = case when p_patch ? 'image' then left(p_patch ->> 'image', 300) else image end,
    description = case when p_patch ? 'description' then left(p_patch ->> 'description', 300) else description end,
    station = case when p_patch ? 'station' then (p_patch ->> 'station')::public.station else station end,
    stock = case when p_patch ? 'stock' then (p_patch ->> 'stock')::int else stock end,
    ingredients = case when p_patch ? 'ingredients' and jsonb_typeof(p_patch -> 'ingredients') = 'array'
      then array(select left(trim(x), 40) from jsonb_array_elements_text(p_patch -> 'ingredients') x where trim(x) <> '' limit 30)
      else ingredients end
  where id = p_id;
  result := public.wrap_changes('{}'::jsonb, null, null, null, array[p_id], null);
  if coalesce(p_rid, '') <> '' then
    insert into public.idempotency (rid, staff_id, response) values (p_rid, me, result);
  end if;
  return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.create_order(p_table_id text, p_items jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  role text := public.app_role();
  me text := public.app_staff_id();
  cached jsonb;
  t public.dining_tables%rowtype;
  line jsonb;
  m public.menu_items%rowtype;
  q int;
  oid text;
  iid text;
  item_ids text[] := '{}';
  result jsonb;
begin
  if role not in ('admin', 'server') then perform public.raise_app('forbidden', 'Your role cannot do this'); end if;
  if coalesce(p_rid, '') <> '' then
    select response into cached from public.idempotency where rid = p_rid and staff_id = me;
    if cached is not null then return cached; end if;
  end if;
  select * into t from public.dining_tables where id = p_table_id and deleted_at is null for update;
  if not found then perform public.raise_app('not_found', 'Table not found'); end if;
  if t.status = 'dirty' then perform public.raise_app('conflict', t.label || ' needs cleaning first'); end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 40 then
    perform public.raise_app('invalid', 'Add at least one item');
  end if;
  for line in select value from jsonb_array_elements(p_items) loop
    select * into m from public.menu_items where id = line ->> 'menuId' and deleted_at is null;
    if not found then perform public.raise_app('not_found', 'Unknown menu item'); end if;
    if m.sold_out then perform public.raise_app('sold_out', m.name || ' is sold out'); end if;
    q := floor(coalesce((line ->> 'qty')::numeric, 0));
    if q < 1 or q > 20 then perform public.raise_app('invalid', 'Quantity must be 1 to 20'); end if;
  end loop;
  select id into oid from public.orders where table_id = t.id and status = 'open' and deleted_at is null;
  if oid is null then
    oid := 'o' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
    insert into public.orders (id, table_id, server_id, status) values (oid, t.id, me, 'open');
  end if;
  for line in select value from jsonb_array_elements(p_items) loop
    q := floor((line ->> 'qty')::numeric);
    iid := 'i' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
    insert into public.order_items (id, order_id, table_id, menu_id, name, qty, price, station, note, seat, status, removed)
    values (
      iid, oid, t.id, line ->> 'menuId', 'pending', q, 0, 'kitchen',
      left(coalesce(line ->> 'note', ''), 120),
      greatest(0, floor(coalesce((line ->> 'seat')::numeric, 0)))::int,
      'received',
      coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(line -> 'removed') = 'array' then line -> 'removed' else '[]'::jsonb end)), '{}')
    );
    item_ids := item_ids || iid;
  end loop;
  update public.dining_tables set status = 'seated', server_id = coalesce(server_id, me) where id = t.id;
  result := public.wrap_changes(jsonb_build_object('orderId', oid), array[oid], item_ids, array[t.id], null, null);
  if coalesce(p_rid, '') <> '' then
    insert into public.idempotency (rid, staff_id, response) values (p_rid, me, result);
  end if;
  return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.sync_delta_changes(since_ms bigint, v bigint, tz text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  since_ts timestamptz := to_timestamp(since_ms / 1000.0);
begin
  if public.app_role() not in ('admin', 'server', 'kitchen', 'bar') then
    perform public.raise_app('forbidden', 'Your role cannot do this');
  end if;
  return jsonb_build_object(
    'ok', true,
    'ver', v,
    'now', (extract(epoch from clock_timestamp()) * 1000)::bigint,
    'tables', coalesce((
      select jsonb_agg(public.table_json(t) order by t.sort, t.id) from public.dining_tables t
      where t.updated_at > since_ts
    ), '[]'::jsonb),
    'menu', coalesce((
      select jsonb_agg(public.menu_json(m) order by m.sort, m.id) from public.menu_items m
      where m.updated_at > since_ts
    ), '[]'::jsonb),
    'orders', coalesce((
      select jsonb_agg(public.order_json(o) order by o.opened_at) from public.orders o
      where o.deleted_at is null and o.updated_at > since_ts
    ), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(public.item_json(i) order by i.created_at) from public.order_items i
      where i.updated_at > since_ts
    ), '[]'::jsonb),
    'reservations', coalesce((
      select jsonb_agg(public.reservation_json(r) order by r.date, r.time) from public.reservations r
      where r.updated_at > since_ts
    ), '[]'::jsonb),
    'staff', case
      when exists (select 1 from public.staff_profiles s where s.updated_at > since_ts) then
        coalesce((
          select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role, 'off', s.locked) order by s.name)
          from public.staff_profiles s where s.deleted_at is null and s.role <> 'printer'
        ), '[]'::jsonb)
      else '[]'::jsonb end,
    'guests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'name', g.name, 'phone', g.phone, 'email', g.email, 'notes', g.notes,
        'deleted', g.deleted_at is not null, 'updatedAt', public.ms(g.updated_at)
      ) order by g.name) from public.guests g
      where g.updated_at > since_ts
    ), '[]'::jsonb),
    'shifts', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.staff_id, 'd', s.days) order by s.staff_id)
      from public.shifts s where s.updated_at > since_ts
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
      where n.updated_at > since_ts
    ), '[]'::jsonb),
    'printJobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id, 'station', j.station, 'text', j.body, 'printed', j.printed, 'at', public.ms(j.created_at)
      ) order by j.created_at) from public.print_jobs j
      where j.updated_at > since_ts
    ), '[]'::jsonb),
    'settings', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id) || a.data order by a.id)
      from public.app_settings a
      where a.updated_at > since_ts
    ), '[]'::jsonb)
  );
end $function$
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
CREATE OR REPLACE FUNCTION public.gcal_try_lock(p_secs integer DEFAULT 60)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  with u as (update public.gcal_lock set until = now() + make_interval(secs => p_secs) where id = 1 and until < now() returning 1)
  select exists(select 1 from u);
$function$
;
CREATE OR REPLACE FUNCTION public.gcal_unlock()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$ update public.gcal_lock set until = 'epoch' where id = 1; $function$
;
CREATE OR REPLACE FUNCTION public.gcal_pending(p_limit integer DEFAULT 40)
 RETURNS TABLE(reservation_id text, name text, phone text, email text, date date, "time" text, party integer, table_label text, notes text, source text, status text, event_id text, conn_id uuid, gone boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  (select r.id, r.name, r.phone, r.email, r.date, r.time, r.party, t.label, r.notes, r.source, r.status, l.event_id, l.conn_id,
          (r.deleted_at is not null or r.status in ('cancelled','no_show'))
   from public.reservations r
   left join public.dining_tables t on t.id = r.table_id
   left join public.gcal_links l on l.reservation_id = r.id
   where (l.reservation_id is null and r.deleted_at is null and r.status not in ('cancelled','no_show') and r.date >= current_date - 1 and r.date <= current_date + 400)
      or (l.reservation_id is not null and r.updated_at > l.synced_at)
   order by r.updated_at
   limit p_limit)
  union all
  (select l.reservation_id, null, null, null, null, null, null, null, null, null, null, l.event_id, l.conn_id, true
   from public.gcal_links l where not exists (select 1 from public.reservations r where r.id = l.reservation_id) limit 20);
$function$
;
CREATE OR REPLACE FUNCTION private.rb_mail_on()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.google_connection g where g.scopes like '%gmail.send%')
$function$
;
CREATE OR REPLACE FUNCTION private.rb_auto(p_kind text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select (s.data->'auto'->>p_kind)::boolean from public.app_settings s where s.id = 'mail'), true)
$function$
;
CREATE OR REPLACE FUNCTION private.rb_reservation_mail()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_today date := (now() at time zone 'Europe/Budapest')::date;
begin
  if coalesce(btrim(new.email),'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or new.deleted_at is not null or new.date < v_today or not private.rb_mail_on() then
    return new;
  end if;
  if tg_op = 'INSERT' and new.status::text = 'booked' and private.rb_auto('confirm') then
    insert into public.rb_outbox (reservation_id, kind, recipient) values (new.id, 'confirm', lower(btrim(new.email))) on conflict do nothing;
  elsif tg_op = 'UPDATE' and new.status::text = 'cancelled' and old.status::text <> 'cancelled' and private.rb_auto('cancel') then
    insert into public.rb_outbox (reservation_id, kind, recipient) values (new.id, 'cancel', lower(btrim(new.email))) on conflict do nothing;
  elsif tg_op = 'UPDATE' and new.status::text = 'booked' and coalesce(btrim(old.email),'') = '' and private.rb_auto('confirm') then
    insert into public.rb_outbox (reservation_id, kind, recipient) values (new.id, 'confirm', lower(btrim(new.email))) on conflict do nothing;
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.rb_queue_reminders()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
  if not private.rb_mail_on() or not private.rb_auto('remind') then return 0; end if;
  insert into public.rb_outbox (reservation_id, kind, recipient)
  select r.id, 'remind', lower(btrim(r.email)) from public.reservations r
  where r.deleted_at is null and r.status::text = 'booked' and r.date = (now() at time zone 'Europe/Budapest')::date + 1
    and coalesce(btrim(r.email),'') ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and r.created_at < now() - interval '2 hours'
  on conflict do nothing;
  get diagnostics n = row_count; return n;
end $function$
;
CREATE OR REPLACE FUNCTION public.items_recalc_stmt()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare oid text;
begin
  if tg_op = 'INSERT' then
    for oid in select distinct order_id from new_rows order by 1 loop perform public.recalc_order(oid); end loop;
  elsif tg_op = 'DELETE' then
    for oid in select distinct order_id from old_rows order by 1 loop perform public.recalc_order(oid); end loop;
  else
    for oid in
      select distinct x.order_id from (
        select n.order_id, o.order_id as old_order from new_rows n join old_rows o on o.id = n.id
        where n.qty is distinct from o.qty or n.price is distinct from o.price
           or (n.status = 'void') is distinct from (o.status = 'void')
           or n.deleted_at is distinct from o.deleted_at or n.order_id is distinct from o.order_id
      ) c cross join lateral (values (c.order_id), (c.old_order)) x(order_id)
      order by 1
    loop perform public.recalc_order(oid); end loop;
  end if;
  return null;
end $function$
;
CREATE OR REPLACE FUNCTION public.sync_push(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare n int := 0; c int;
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'bad payload'; end if;
  if jsonb_array_length(coalesce(p->'menu', '[]')) > 0 then
    perform 1 from public.menu_items where id = any(array(select je.v->>'id' from jsonb_array_elements(p->'menu') as je(v))) order by id for update;
    update public.menu_items t set name = r.name, category = r.category, station = r.station, price = r.price,
      description = r.description, image = r.image, ingredients = r.ingredients
    from jsonb_populate_recordset(null::public.menu_items, p->'menu') r where t.id = r.id;
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'stock', '[]')) > 0 then
    perform 1 from public.menu_items where id = any(array(select je.v->>'id' from jsonb_array_elements(p->'stock') as je(v))) order by id for update;
    update public.menu_items t set stock = r.stock, sold_out = r.sold_out
    from jsonb_populate_recordset(null::public.menu_items, p->'stock') r where t.id = r.id;
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'menuDel', '[]')) > 0 then
    update public.menu_items set deleted_at = now() where id = any(array(select jsonb_array_elements_text(p->'menuDel')));
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'orders', '[]')) > 0 then
    perform 1 from public.orders where id = any(array(select je.v->>'id' from jsonb_array_elements(p->'orders') as je(v))) order by id for update;
    update public.orders t set status = r.status, discount_pct = r.discount_pct, server_id = r.server_id,
      payment_method = r.payment_method, tip = r.tip, tip_to = r.tip_to
    from jsonb_populate_recordset(null::public.orders, p->'orders') r where t.id = r.id;
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'items', '[]')) > 0 then
    perform 1 from public.order_items where id = any(array(select je.v->>'id' from jsonb_array_elements(p->'items') as je(v))) order by id for update;
    update public.order_items t set qty = r.qty, note = r.note, seat = r.seat, status = r.status, edited = r.edited,
      printed = r.printed, served_by = r.served_by, removed = r.removed
    from jsonb_populate_recordset(null::public.order_items, p->'items') r where t.id = r.id;
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'itemStatus', '[]')) > 0 then
    perform 1 from public.order_items where id = any(array(select je.v->>'id' from jsonb_array_elements(p->'itemStatus') as je(v))) order by id for update;
    update public.order_items t set status = r.status
    from jsonb_populate_recordset(null::public.order_items, p->'itemStatus') r where t.id = r.id;
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'tables', '[]')) > 0 then
    perform 1 from public.dining_tables where id = any(array(select je.v->>'id' from jsonb_array_elements(p->'tables') as je(v))) order by id for update;
    update public.dining_tables t set label = r.label, zone = r.zone, seats = r.seats, x = r.x, y = r.y, w = r.w, h = r.h,
      shape = r.shape, rotation = r.rotation, status = r.status, server_id = r.server_id
    from jsonb_populate_recordset(null::public.dining_tables, p->'tables') r where t.id = r.id;
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'tablesDel', '[]')) > 0 then
    update public.dining_tables set deleted_at = now() where id = any(array(select jsonb_array_elements_text(p->'tablesDel')));
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'res', '[]')) > 0 then
    perform 1 from public.reservations where id = any(array(select je.v->>'id' from jsonb_array_elements(p->'res') as je(v))) order by id for update;
    update public.reservations t set name = r.name, phone = r.phone, email = r.email, date = r.date, time = r.time,
      party = r.party, table_id = r.table_id, notes = r.notes, source = r.source, status = r.status
    from jsonb_populate_recordset(null::public.reservations, p->'res') r where t.id = r.id;
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'resDel', '[]')) > 0 then
    update public.reservations set deleted_at = now() where id = any(array(select jsonb_array_elements_text(p->'resDel')));
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'guests', '[]')) > 0 then
    perform 1 from public.guests where id = any(array(select je.v->>'id' from jsonb_array_elements(p->'guests') as je(v))) order by id for update;
    update public.guests t set name = r.name, phone = r.phone, email = r.email, notes = r.notes
    from jsonb_populate_recordset(null::public.guests, p->'guests') r where t.id = r.id;
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'guestsDel', '[]')) > 0 then
    update public.guests set deleted_at = now() where id = any(array(select jsonb_array_elements_text(p->'guestsDel')));
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'notes', '[]')) > 0 then
    perform 1 from public.notes where id = any(array(select je.v->>'id' from jsonb_array_elements(p->'notes') as je(v))) order by id for update;
    update public.notes t set read = r.read
    from jsonb_populate_recordset(null::public.notes, p->'notes') r where t.id = r.id;
    get diagnostics c = row_count; n := n + c;
  end if;
  if jsonb_array_length(coalesce(p->'jobs', '[]')) > 0 then
    perform 1 from public.print_jobs where id = any(array(select je.v->>'id' from jsonb_array_elements(p->'jobs') as je(v))) order by id for update;
    update public.print_jobs t set printed = r.printed
    from jsonb_populate_recordset(null::public.print_jobs, p->'jobs') r where t.id = r.id;
    get diagnostics c = row_count; n := n + c;
  end if;
  return jsonb_build_object('ok', true, 'rows', n);
end $function$
;

-- trig
CREATE TRIGGER staff_profiles_touch BEFORE UPDATE ON public.staff_profiles FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER staff_profiles_bump AFTER INSERT OR DELETE OR UPDATE ON public.staff_profiles FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER dining_tables_touch BEFORE UPDATE ON public.dining_tables FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER dining_tables_bump AFTER INSERT OR DELETE OR UPDATE ON public.dining_tables FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER menu_items_touch BEFORE UPDATE ON public.menu_items FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER menu_items_bump AFTER INSERT OR DELETE OR UPDATE ON public.menu_items FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER orders_touch BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER orders_bump AFTER INSERT OR DELETE OR UPDATE ON public.orders FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER order_items_touch BEFORE UPDATE ON public.order_items FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER order_items_bump AFTER INSERT OR DELETE OR UPDATE ON public.order_items FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER guests_touch BEFORE UPDATE ON public.guests FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER guests_bump AFTER INSERT OR DELETE OR UPDATE ON public.guests FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER reservations_touch BEFORE UPDATE ON public.reservations FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER reservations_bump AFTER INSERT OR DELETE OR UPDATE ON public.reservations FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER shift_types_touch BEFORE UPDATE ON public.shift_types FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER shift_types_bump AFTER INSERT OR DELETE OR UPDATE ON public.shift_types FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER shifts_touch BEFORE UPDATE ON public.shifts FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER shifts_bump AFTER INSERT OR DELETE OR UPDATE ON public.shifts FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER notes_touch BEFORE UPDATE ON public.notes FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER notes_bump AFTER INSERT OR DELETE OR UPDATE ON public.notes FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER print_jobs_touch BEFORE UPDATE ON public.print_jobs FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER print_jobs_bump AFTER INSERT OR DELETE OR UPDATE ON public.print_jobs FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER app_settings_touch BEFORE UPDATE ON public.app_settings FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER app_settings_bump AFTER INSERT OR DELETE OR UPDATE ON public.app_settings FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER devices_touch BEFORE UPDATE ON public.devices FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER devices_bump AFTER INSERT OR DELETE OR UPDATE ON public.devices FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER payments_bump AFTER INSERT OR DELETE ON public.payments FOR EACH STATEMENT EXECUTE FUNCTION bump_ver();
CREATE TRIGGER order_items_push AFTER INSERT OR UPDATE OF status ON public.order_items FOR EACH ROW EXECUTE FUNCTION enqueue_push();
CREATE TRIGGER menu_guard BEFORE INSERT OR UPDATE ON public.menu_items FOR EACH ROW EXECUTE FUNCTION menu_guard();
CREATE TRIGGER table_guard BEFORE INSERT OR UPDATE ON public.dining_tables FOR EACH ROW EXECUTE FUNCTION table_guard();
CREATE TRIGGER item_guard BEFORE INSERT OR UPDATE ON public.order_items FOR EACH ROW EXECUTE FUNCTION item_guard();
CREATE TRIGGER order_guard BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION order_guard();
CREATE TRIGGER order_payments AFTER UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION order_payments();
CREATE TRIGGER note_guard BEFORE UPDATE ON public.notes FOR EACH ROW EXECUTE FUNCTION note_guard();
CREATE TRIGGER print_guard BEFORE UPDATE ON public.print_jobs FOR EACH ROW EXECUTE FUNCTION print_guard();
CREATE TRIGGER restobar_owner_email AFTER INSERT ON public.reservations FOR EACH ROW EXECUTE FUNCTION private.restobar_hook_trigger();
CREATE TRIGGER restobar_owner_email_upd AFTER UPDATE ON public.reservations FOR EACH ROW WHEN (((old.status IS DISTINCT FROM new.status) OR (old.date IS DISTINCT FROM new.date) OR (old."time" IS DISTINCT FROM new."time") OR (old.party IS DISTINCT FROM new.party) OR (old.table_id IS DISTINCT FROM new.table_id))) EXECUTE FUNCTION private.restobar_hook_trigger();
CREATE TRIGGER rb_reservation_mail AFTER INSERT OR UPDATE OF status, email ON public.reservations FOR EACH ROW EXECUTE FUNCTION private.rb_reservation_mail();
CREATE TRIGGER item_recalc_ins AFTER INSERT ON public.order_items REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION items_recalc_stmt();
CREATE TRIGGER item_recalc_upd AFTER UPDATE ON public.order_items REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION items_recalc_stmt();
CREATE TRIGGER item_recalc_del AFTER DELETE ON public.order_items REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION items_recalc_stmt();

-- rls
alter table public.orders enable row level security;
alter table public.dining_tables enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.payments enable row level security;
alter table public.guests enable row level security;
alter table public.reservations enable row level security;
alter table public.menu_items enable row level security;
alter table public.order_items enable row level security;
alter table public.push_queue enable row level security;
alter table public.devices enable row level security;
alter table public.shifts enable row level security;
alter table public.shift_types enable row level security;
alter table public.notes enable row level security;
alter table public.app_settings enable row level security;
alter table public.idempotency enable row level security;
alter table public.google_connection enable row level security;
alter table public.sync_state enable row level security;
alter table public.gcal_links enable row level security;
alter table public.print_jobs enable row level security;
alter table public.gcal_lock enable row level security;
alter table public.rb_outbox enable row level security;
alter table public.rb_inbox enable row level security;

-- pol
create policy staff_read on public.staff_profiles for SELECT to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role)) ;
create policy tables_read on public.dining_tables for SELECT to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role)) ;
create policy tables_write on public.dining_tables for INSERT to authenticated  with check (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role));
create policy tables_update on public.dining_tables for UPDATE to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role)) with check (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role));
create policy tables_delete on public.dining_tables for DELETE to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role)) ;
create policy menu_read on public.menu_items for SELECT to authenticated using ((( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role) OR ((( SELECT app_role() AS app_role) = 'kitchen'::text) AND (station = 'kitchen'::station)) OR ((( SELECT app_role() AS app_role) = 'bar'::text) AND (station = 'bar'::station)))) ;
create policy menu_insert on public.menu_items for INSERT to authenticated  with check (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role));
create policy menu_update on public.menu_items for UPDATE to authenticated using ((( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role) OR ((( SELECT app_role() AS app_role) = 'kitchen'::text) AND (station = 'kitchen'::station)) OR ((( SELECT app_role() AS app_role) = 'bar'::text) AND (station = 'bar'::station)))) with check ((( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role) OR ((( SELECT app_role() AS app_role) = 'kitchen'::text) AND (station = 'kitchen'::station)) OR ((( SELECT app_role() AS app_role) = 'bar'::text) AND (station = 'bar'::station))));
create policy menu_delete on public.menu_items for DELETE to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role)) ;
create policy orders_read on public.orders for SELECT to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role)) ;
create policy orders_insert on public.orders for INSERT to authenticated  with check (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role));
create policy orders_update on public.orders for UPDATE to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role)) with check (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role));
create policy items_read on public.order_items for SELECT to authenticated using ((( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role) OR ((( SELECT app_role() AS app_role) = 'kitchen'::text) AND (station = 'kitchen'::station)) OR ((( SELECT app_role() AS app_role) = 'bar'::text) AND (station = 'bar'::station)))) ;
create policy items_insert on public.order_items for INSERT to authenticated  with check ((( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role) AND (status = 'received'::item_status)));
create policy items_update on public.order_items for UPDATE to authenticated using ((( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role) OR ((( SELECT app_role() AS app_role) = 'kitchen'::text) AND (station = 'kitchen'::station)) OR ((( SELECT app_role() AS app_role) = 'bar'::text) AND (station = 'bar'::station)))) with check ((( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role) OR ((( SELECT app_role() AS app_role) = 'kitchen'::text) AND (station = 'kitchen'::station)) OR ((( SELECT app_role() AS app_role) = 'bar'::text) AND (station = 'bar'::station))));
create policy payments_read on public.payments for SELECT to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role)) ;
create policy payments_insert on public.payments for INSERT to authenticated  with check (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role));
create policy guests_all on public.guests for ALL to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role)) with check (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role));
create policy reservations_all on public.reservations for ALL to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role)) with check (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text]) AS is_role));
create policy shift_types_read on public.shift_types for SELECT to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role)) ;
create policy shifts_read on public.shifts for SELECT to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role)) ;
create policy notes_read on public.notes for SELECT to authenticated using ((( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role) OR (to_staff = ( SELECT app_staff_id() AS app_staff_id)))) ;
create policy notes_insert on public.notes for INSERT to authenticated  with check (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role));
create policy notes_update on public.notes for UPDATE to authenticated using ((( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role) OR (to_staff = ( SELECT app_staff_id() AS app_staff_id)))) with check ((( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role) OR (to_staff = ( SELECT app_staff_id() AS app_staff_id))));
create policy print_read on public.print_jobs for SELECT to authenticated using ((( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'printer'::text]) AS is_role) OR ((( SELECT app_role() AS app_role) = 'kitchen'::text) AND (station = 'kitchen'::station)) OR ((( SELECT app_role() AS app_role) = 'bar'::text) AND (station = 'bar'::station)))) ;
create policy print_insert on public.print_jobs for INSERT to authenticated  with check (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role));
create policy print_update on public.print_jobs for UPDATE to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'printer'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role)) with check ((( SELECT is_role(VARIADIC ARRAY['admin'::text, 'printer'::text]) AS is_role) OR ((( SELECT app_role() AS app_role) = 'kitchen'::text) AND (station = 'kitchen'::station)) OR ((( SELECT app_role() AS app_role) = 'bar'::text) AND (station = 'bar'::station)) OR (( SELECT app_role() AS app_role) = 'server'::text)));
create policy settings_read on public.app_settings for SELECT to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role)) ;
create policy devices_all on public.devices for ALL to authenticated using ((( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role) OR (staff_id = ( SELECT app_staff_id() AS app_staff_id)))) with check (((staff_id = ( SELECT app_staff_id() AS app_staff_id)) AND ( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role)));
create policy shifts_insert on public.shifts for INSERT to authenticated  with check (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role));
create policy sync_read on public.sync_state for SELECT to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text, 'server'::text, 'kitchen'::text, 'bar'::text]) AS is_role)) ;
create policy shift_types_insert on public.shift_types for INSERT to authenticated  with check (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role));
create policy shift_types_update on public.shift_types for UPDATE to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role)) with check (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role));
create policy shift_types_delete on public.shift_types for DELETE to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role)) ;
create policy shifts_update on public.shifts for UPDATE to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role)) with check (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role));
create policy shifts_delete on public.shifts for DELETE to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role)) ;
create policy settings_insert on public.app_settings for INSERT to authenticated  with check (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role));
create policy settings_update on public.app_settings for UPDATE to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role)) with check (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role));
create policy settings_delete on public.app_settings for DELETE to authenticated using (( SELECT is_role(VARIADIC ARRAY['admin'::text]) AS is_role)) ;
