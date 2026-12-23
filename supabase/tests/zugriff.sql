-- Prüft die Zugriffsregeln mit zwei erfundenen Konten. Im SQL-Editor ganz ausführen.
-- «Alles in Ordnung» heisst bestanden, sonst bricht der Test mit einer Meldung ab.
-- Am Ende wird alles zurückgenommen, echte Daten bleiben unberührt.
begin;

insert into auth.users (id) values
  ('00000000-0000-4000-8000-00000000000a'),
  ('00000000-0000-4000-8000-00000000000b');

-- Konto A legt zwei Einträge an.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
insert into public.eintraege (art, id, wert, geaendert) values
  ('tour', 't1', '{"name":"neu"}', now() - interval '1 hour'),
  ('besuch', 'b1', '{"datum":"2026-12-23"}', now() - interval '1 hour');

do $$
begin
  assert (select count(*) from public.eintraege) = 2, 'A sieht die eigenen Einträge nicht';

  -- Älter verliert, neuer gewinnt
  insert into public.eintraege (art, id, wert, geaendert) values ('tour', 't1', '{"name":"alt"}', now() - interval '2 hours')
    on conflict (besitzer, art, id) do update set wert = excluded.wert, geaendert = excluded.geaendert;
  assert (select wert ->> 'name' from public.eintraege where id = 't1') = 'neu', 'Eine ältere Änderung hat gewonnen';
  insert into public.eintraege (art, id, wert, geaendert) values ('tour', 't1', null, now())
    on conflict (besitzer, art, id) do update set wert = excluded.wert, geaendert = excluded.geaendert;
  assert (select wert is null from public.eintraege where id = 't1'), 'Eine neuere Änderung ging verloren';

  -- Die Uhr des Geräts geht ein Jahr vor
  update public.eintraege set geaendert = now() + interval '1 year' where id = 'b1';
  assert (select geaendert <= clock_timestamp() from public.eintraege where id = 'b1'), 'Zeit aus der Zukunft angenommen';
end $$;

-- Konto B sieht und ändert nichts davon.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
do $$
declare
  n int;
begin
  assert (select count(*) from public.eintraege) = 0, 'B sieht Einträge von A';
  update public.eintraege set wert = '{}';
  get diagnostics n = row_count;
  assert n = 0, 'B ändert Einträge von A';
  begin
    insert into public.eintraege (besitzer, art, id, wert, geaendert)
      values ('00000000-0000-4000-8000-00000000000a', 'tour', 'fremd', '{}', now());
    raise exception 'B schreibt ins Konto von A' using errcode = 'assert_failure';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.eintraege;
    raise exception 'Löschen am Abgleich vorbei ist erlaubt' using errcode = 'assert_failure';
  exception when insufficient_privilege then null;
  end;
  insert into public.eintraege (art, id, wert, geaendert) values ('tour', 't1', '{"name":"von B"}', now());
  begin
    update public.eintraege set besitzer = '00000000-0000-4000-8000-00000000000a', id = 'geschenk';
    raise exception 'B verschenkt Einträge an A' using errcode = 'assert_failure';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Gäste sehen nichts und dürfen nichts.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  begin
    perform 1 from public.eintraege;
    raise exception 'Gäste lesen die Tabelle' using errcode = 'assert_failure';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.konto_loeschen();
    raise exception 'Gäste rufen konto_loeschen auf' using errcode = 'assert_failure';
  exception when insufficient_privilege then null;
  end;
end $$;

-- B löscht das eigene Konto, A bleibt.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
select public.konto_loeschen();
reset role;
do $$
begin
  assert (select count(*) from auth.users where id = '00000000-0000-4000-8000-00000000000b') = 0, 'Konto B ist noch da';
  assert (select count(*) from public.eintraege where besitzer = '00000000-0000-4000-8000-00000000000b') = 0, 'Einträge von B sind noch da';
  assert (select count(*) from public.eintraege where besitzer = '00000000-0000-4000-8000-00000000000a') = 2, 'Einträge von A fehlen';
end $$;

rollback;
select 'Alles in Ordnung' as ergebnis;
