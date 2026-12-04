-- Import historii z intervals.icu (jednorazowy, wznawialny).
-- Zwykła synchronizacja pobiera tylko ostatnie tygodnie; ten import dociąga starsze treningi,
-- wellness i moc co 1 s (do krzywych mocy, peaków na zmęczeniu i raportów rocznych).
-- Przerabia porcje co 5 minut (pg_cron → /api/cron/import-historii), aż wszystkie zadania się skończą.

-- ---------- Zadania importu: jeden wiersz na zawodnika ----------
create table public.intervals_backfill (
  athlete_id    uuid primary key references public.profiles (id) on delete cascade,
  od            date not null,
  do_dnia       date not null,
  kursor        date not null,            -- pierwszy dzień, którego lista treningów i wellness nie są jeszcze pobrane
  zakonczono_at timestamptz,
  blad          text,
  updated_at    timestamptz not null default now()
);

-- ---------- Moc co 1 s (lekka – sama moc, bez innych przebiegów) ----------
create table public.activity_power (
  activity_id text primary key references public.activities (id) on delete cascade,
  athlete_id  uuid not null references public.profiles (id) on delete cascade,
  watts       smallint[] not null,        -- moc od startu, co 1 s; przerwy w zapisie = 0; pusta tablica = brak mocy w pliku
  created_at  timestamptz not null default now()
);
create index activity_power_athlete_idx on public.activity_power (athlete_id);

revoke all on public.intervals_backfill, public.activity_power from anon, authenticated;
grant select on public.intervals_backfill, public.activity_power to authenticated;
grant select, insert, update, delete on public.intervals_backfill, public.activity_power to service_role;

alter table public.intervals_backfill enable row level security;
alter table public.activity_power     enable row level security;

-- Moc: zawodnik swoją, trener główny wszystkich (trener motoryczny – nie, jak przy przebiegach)
create policy activity_power_select on public.activity_power for select to authenticated
  using (athlete_id = auth.uid() or public.is_head_coach());
-- Postęp importu widzi tylko trener główny
create policy intervals_backfill_select on public.intervals_backfill for select to authenticated
  using (public.is_head_coach());

-- Treningi z mocą, dla których nie ma jeszcze zapisu mocy co 1 s
create or replace function public.treningi_bez_mocy(p_athlete uuid, p_od date, p_do date, p_limit integer)
returns setof text
language sql stable
set search_path = public
as $$
  select a.id
  from public.activities a
  where a.athlete_id = p_athlete
    and a.day between p_od and p_do
    and a.avg_watts is not null
    and not exists (select 1 from public.activity_power p where p.activity_id = a.id)
  order by a.day
  limit p_limit;
$$;
revoke all on function public.treningi_bez_mocy(uuid, date, date, integer) from public, anon, authenticated;
grant execute on function public.treningi_bez_mocy(uuid, date, date, integer) to service_role;

-- Zadania dla wszystkich powiązanych zawodników: od 1.01.2025 do dziś
insert into public.intervals_backfill (athlete_id, od, do_dnia, kursor)
select athlete_id, date '2025-01-01', current_date, date '2025-01-01'
from public.athlete_profiles
where intervals_athlete_id is not null
on conflict (athlete_id) do nothing;

-- Harmonogram: co 5 minut, dopóki są niezakończone zadania (potem wywołanie nic nie robi)
select cron.schedule(
  'import-historii-intervals',
  '*/5 * * * *',
  $$
  select net.http_get(
    url := 'https://pos-app-one-omega.vercel.app/api/cron/import-historii',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'), '')
    ),
    timeout_milliseconds := 300000
  )
  where exists (select 1 from vault.decrypted_secrets where name = 'cron_secret')
    and exists (select 1 from public.intervals_backfill where zakonczono_at is null);
  $$
);
