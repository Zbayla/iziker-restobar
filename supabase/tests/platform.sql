-- Small stand-ins for the parts Supabase provides (sign-in, live messages, web calls, secrets), so the real
-- database rules can run on a plain Postgres. They only record what would have been sent.
do $$ begin
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create role authenticator login password 'local-only' noinherit;
exception when duplicate_object then null; end $$;
grant anon, authenticated, service_role to authenticator;
alter role authenticated set statement_timeout = '8s';
alter role anon set statement_timeout = '3s';
create schema auth; create schema realtime; create schema net; create schema vault; create schema extensions; create schema cron;
create table auth.users (id uuid primary key default gen_random_uuid());
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create table realtime.messages (id bigint generated always as identity, payload jsonb, event text, topic text, at timestamptz default clock_timestamp());
create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql security definer
  as $$ insert into realtime.messages (payload, event, topic) values (payload, event, topic) $$;
create table net.calls (id bigint generated always as identity, url text, body jsonb, headers jsonb, at timestamptz default clock_timestamp());
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql security definer
  as $$ insert into net.calls (url, body, headers) values (url, body, headers) returning id $$;
create view vault.decrypted_secrets as select null::text as name, null::text as decrypted_secret where false;
create table cron.job (jobid bigint generated always as identity, jobname text unique, schedule text, command text, active boolean default true);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql
  as $$ insert into cron.job (jobname, schedule, command) values (job_name, schedule, command) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
grant usage on schema auth, realtime, net, extensions to anon, authenticated, service_role;
create extension if not exists pg_stat_statements schema extensions;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create function cron.unschedule(job_id bigint) returns boolean language sql as $$ delete from cron.job where jobid = job_id returning true $$;
