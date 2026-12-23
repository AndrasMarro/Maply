-- Nur für Tests ausserhalb von Supabase: bildet nach, was ein Supabase-Projekt schon mitbringt.
-- Nicht im SQL-Editor ausführen.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
$$;
grant usage on schema auth, public to anon, authenticated;
-- Ältere Projekte geben neuen Tabellen und Funktionen von selbst alle Rechte. Das SQL muss auch dann dicht sein.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
