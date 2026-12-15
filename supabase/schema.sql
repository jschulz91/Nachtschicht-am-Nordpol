-- Nachtschicht am Nordpol: Datenbank für Supabase
--
-- Einrichten: In Supabase links auf „SQL Editor“, alles hier einfügen und auf „Run“ klicken.
-- Das Skript lässt sich gefahrlos mehrmals ausführen.
--
-- Sicherheit: Der öffentliche Schlüssel steht im Browser und das Repository ist öffentlich.
-- Deshalb meldet sich jedes Handy anonym an (Authentication, „Allow anonymous sign-ins“), und
-- Row Level Security erlaubt jedem nur, was ihm zusteht: das eigene Profil, die eigenen
-- Ergebnisse und als Spielleiter den Stand des eigenen Spiels. Eröffnen, Beitreten und Verlassen
-- laufen über Funktionen, die die Regeln prüfen, zum Beispiel höchstens 8 Wichtel pro Spiel.

-- Uhrzeit des Servers in Millisekunden seit 1970, wie Date.now() im Browser.
-- Die Handys stellen damit ihre Uhr, damit Countdown und Rundenende überall gleich sind.
create or replace function public.serverzeit()
returns bigint
language sql
volatile
set search_path = ''
as $$
  select (extract(epoch from clock_timestamp()) * 1000)::bigint
$$;

-- Tabellen --------------------------------------------------------------------------------------

create table if not exists public.spieler (
  id uuid primary key,
  name text not null check (char_length(btrim(name)) between 1 and 20),
  fakten jsonb not null default '[]'::jsonb
    check (jsonb_typeof(fakten) = 'array' and jsonb_array_length(fakten) <= 2),
  seed bigint not null check (seed between 0 and 4294967295),
  aktualisiert_am bigint not null default public.serverzeit()
);

create table if not exists public.spiele (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.spieler (id),
  minispiel text not null check (minispiel in ('schneeballjagd', 'rentierrennen', 'zeichnen')),
  runden int not null check (runden between 1 and 5),
  status text not null default 'lobby'
    check (status in ('lobby', 'runde', 'rundenende', 'beendet', 'abgebrochen')),
  runde int not null default 0,
  startwert bigint check (startwert between 0 and 4294967295),
  start_at bigint,
  rundenende_at bigint,
  erstellt_am bigint not null default public.serverzeit(),
  beendet_am bigint,
  check (runde between 0 and runden)
);

create table if not exists public.teilnahmen (
  spiel_id uuid not null references public.spiele (id) on delete cascade,
  spieler_id uuid not null references public.spieler (id),
  am bigint not null default public.serverzeit(),
  primary key (spiel_id, spieler_id)
);
create index if not exists teilnahmen_spieler on public.teilnahmen (spieler_id);

create table if not exists public.ergebnisse (
  spiel_id uuid not null references public.spiele (id) on delete cascade,
  spieler_id uuid not null references public.spieler (id),
  runde int not null check (runde between 1 and 5),
  punkte int not null check (punkte between 0 and 100000),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  am bigint not null default public.serverzeit(),
  primary key (spiel_id, spieler_id, runde)
);

-- Rechte: Lesen dürfen alle Angemeldeten, schreiben nur das, was die Regeln unten erlauben ------

-- Ausdrücklich, falls neue Tabellen im Projekt nicht automatisch freigegeben werden.
grant usage on schema public to anon, authenticated;
revoke all on table public.spieler, public.spiele, public.teilnahmen, public.ergebnisse from anon, authenticated;
grant select, insert, update on public.spieler to authenticated;
grant select on public.spiele, public.teilnahmen, public.ergebnisse to authenticated;
grant update (status, runde, startwert, start_at, rundenende_at, beendet_am) on public.spiele to authenticated;
grant insert on public.ergebnisse to authenticated;

alter table public.spieler enable row level security;
alter table public.spiele enable row level security;
alter table public.teilnahmen enable row level security;
alter table public.ergebnisse enable row level security;

drop policy if exists "Alle lesen" on public.spieler;
create policy "Alle lesen" on public.spieler
  for select to authenticated using (true);

drop policy if exists "Eigenes Profil anlegen" on public.spieler;
create policy "Eigenes Profil anlegen" on public.spieler
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists "Eigenes Profil ändern" on public.spieler;
create policy "Eigenes Profil ändern" on public.spieler
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "Alle lesen" on public.spiele;
create policy "Alle lesen" on public.spiele
  for select to authenticated using (true);

drop policy if exists "Spielleiter steuert sein Spiel" on public.spiele;
create policy "Spielleiter steuert sein Spiel" on public.spiele
  for update to authenticated
  using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));

drop policy if exists "Alle lesen" on public.teilnahmen;
create policy "Alle lesen" on public.teilnahmen
  for select to authenticated using (true);

drop policy if exists "Alle lesen" on public.ergebnisse;
create policy "Alle lesen" on public.ergebnisse
  for select to authenticated using (true);

-- Ein Ergebnis nur für sich selbst, nur in einem Spiel, in dem man mitspielt, und nur für die
-- laufende Runde.
drop policy if exists "Eigenes Ergebnis eintragen" on public.ergebnisse;
create policy "Eigenes Ergebnis eintragen" on public.ergebnisse
  for insert to authenticated
  with check (
    spieler_id = (select auth.uid())
    and exists (
      select 1
      from public.teilnahmen t
      join public.spiele s on s.id = t.spiel_id
      where t.spiel_id = ergebnisse.spiel_id
        and t.spieler_id = (select auth.uid())
        and s.runde = ergebnisse.runde
        and s.status in ('runde', 'rundenende', 'beendet')
    )
  );

-- Funktionen für Eröffnen, Beitreten und Verlassen -------------------------------------------------

create or replace function public.spiel_eroeffnen(p_minispiel text, p_runden int)
returns public.spiele
language plpgsql
security definer
set search_path = ''
as $$
declare
  ich uuid := auth.uid();
  neu public.spiele;
begin
  if ich is null or not exists (select 1 from public.spieler where id = ich) then
    raise exception 'Bitte melde dich zuerst an.';
  end if;
  insert into public.spiele (host_id, minispiel, runden)
  values (ich, p_minispiel, p_runden)
  returning * into neu;
  insert into public.teilnahmen (spiel_id, spieler_id) values (neu.id, ich);
  return neu;
end;
$$;

create or replace function public.spiel_beitreten(p_spiel uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ich uuid := auth.uid();
  sp public.spiele;
begin
  if ich is null or not exists (select 1 from public.spieler where id = ich) then
    raise exception 'Bitte melde dich zuerst an.';
  end if;
  -- Sperrt das Spiel, damit nicht zwei gleichzeitig den letzten Platz bekommen.
  select * into sp from public.spiele where id = p_spiel for update;
  if not found then
    raise exception 'Das Spiel gibt es nicht mehr.';
  end if;
  if exists (select 1 from public.teilnahmen where spiel_id = p_spiel and spieler_id = ich) then
    return;
  end if;
  if sp.status = 'abgebrochen' then
    raise exception 'Das Spiel wurde abgebrochen.';
  end if;
  if sp.status <> 'lobby' then
    raise exception 'Das Spiel hat schon angefangen.';
  end if;
  if (select count(*) from public.teilnahmen where spiel_id = p_spiel) >= 8 then
    raise exception 'Das Spiel ist voll.';
  end if;
  insert into public.teilnahmen (spiel_id, spieler_id) values (p_spiel, ich);
end;
$$;

-- Der Spielleiter bricht in der Lobby das ganze Spiel ab, alle anderen gehen nur selbst.
create or replace function public.spiel_verlassen(p_spiel uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ich uuid := auth.uid();
  sp public.spiele;
begin
  select * into sp from public.spiele where id = p_spiel for update;
  if not found or ich is null then
    return;
  end if;
  if sp.host_id = ich and sp.status = 'lobby' then
    update public.spiele set status = 'abgebrochen' where id = p_spiel;
  else
    delete from public.teilnahmen where spiel_id = p_spiel and spieler_id = ich;
  end if;
end;
$$;

revoke execute on function public.spiel_eroeffnen(text, int) from public, anon;
revoke execute on function public.spiel_beitreten(uuid) from public, anon;
revoke execute on function public.spiel_verlassen(uuid) from public, anon;
grant execute on function public.spiel_eroeffnen(text, int) to authenticated;
grant execute on function public.spiel_beitreten(uuid) to authenticated;
grant execute on function public.spiel_verlassen(uuid) to authenticated;
grant execute on function public.serverzeit() to anon, authenticated;

-- Realtime: Änderungen an diesen Tabellen gehen sofort an alle Handys ---------------------------

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['spieler', 'spiele', 'teilnahmen', 'ergebnisse'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
