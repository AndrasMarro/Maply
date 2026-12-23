-- Maply: Touren, besuchte Orte und Merkliste pro Konto.
-- Im SQL-Editor von Supabase einmal ganz ausführen. Anleitung: docs/SUPABASE.md

create table public.eintraege (
  besitzer uuid not null default auth.uid() references auth.users (id) on delete cascade,
  art text not null check (art in ('tour', 'besuch', 'vorhaben')),
  id text not null check (char_length(id) between 1 and 200),
  -- Leer heisst gelöscht. Die Zeile bleibt, sonst brächte ein anderes Gerät den Eintrag zurück.
  wert jsonb check (octet_length(wert::text) <= 500000),
  -- Wann auf dem Gerät geändert. Die spätere Änderung gewinnt.
  geaendert timestamptz not null,
  -- Wann hier angekommen. Damit holt ein Gerät nur, was neu ist.
  gespeichert timestamptz not null default clock_timestamp(),
  primary key (besitzer, art, id)
);

create index eintraege_neu on public.eintraege (besitzer, gespeichert);

comment on table public.eintraege is 'Einträge der Maply-App, nur für das eigene Konto sichtbar';

-- Zugriff: angemeldete Personen auf ihre eigenen Zeilen, Gäste auf nichts.
alter table public.eintraege enable row level security;
revoke all on table public.eintraege from public, anon, authenticated;
grant select, insert, update on table public.eintraege to authenticated;

create policy "Eigene Einträge lesen" on public.eintraege
  for select to authenticated
  using ((select auth.uid()) = besitzer);

create policy "Eigene Einträge anlegen" on public.eintraege
  for insert to authenticated
  with check ((select auth.uid()) = besitzer);

create policy "Eigene Einträge ändern" on public.eintraege
  for update to authenticated
  using ((select auth.uid()) = besitzer)
  with check ((select auth.uid()) = besitzer);

-- Eine ältere Änderung überschreibt keine neuere.
create function public.eintrag_pruefen() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  -- Eine vorgehende Uhr soll nicht für immer gewinnen.
  new.geaendert := least(new.geaendert, clock_timestamp());
  if tg_op = 'UPDATE' and new.geaendert < old.geaendert then
    return null;
  end if;
  new.gespeichert := clock_timestamp();
  return new;
end;
$$;

create trigger eintrag_pruefen
  before insert or update on public.eintraege
  for each row execute function public.eintrag_pruefen();

-- Grenze pro Konto, damit niemand die Datenbank füllt.
create function public.menge_pruefen() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if (select count(*) from public.eintraege where besitzer = (select auth.uid())) > 10000 then
    raise exception 'Dieses Konto ist voll' using errcode = 'program_limit_exceeded';
  end if;
  return null;
end;
$$;

create trigger menge_pruefen
  after insert on public.eintraege
  for each statement execute function public.menge_pruefen();

-- Löscht das eigene Konto. Die Einträge verschwinden mit (on delete cascade).
create function public.konto_loeschen() returns void
  language sql
  security definer
  set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke execute on function public.konto_loeschen() from public, anon;
grant execute on function public.konto_loeschen() to authenticated;
revoke execute on function public.eintrag_pruefen(), public.menge_pruefen() from public, anon, authenticated;
