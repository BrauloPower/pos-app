-- =====================================================================
-- Etap 2 – intervals.icu: treningi, wellness, plan, alerty, progi, wskaźniki
-- Zapisuje wyłącznie serwer (service_role). Czytanie przez RLS.
-- =====================================================================

-- ---------- Powiązanie zawodnika z intervals.icu ----------
alter table public.athlete_profiles
  add column if not exists intervals_name text,
  add column if not exists intervals_linked_at timestamptz,
  add column if not exists last_sync_at timestamptz,
  add column if not exists sync_error text;

-- ---------- Treningi wykonane ----------
create table public.activities (
  id                text primary key,                 -- id aktywności w intervals.icu
  athlete_id        uuid not null references public.profiles (id) on delete cascade,
  start_local       timestamp not null,               -- czas lokalny zawodnika
  day               date not null,
  sport             text,                             -- Ride, Run, Swim, WeightTraining...
  name              text,
  description       text,
  moving_time       integer,                          -- s
  elapsed_time      integer,
  distance          numeric,                          -- m
  elevation_gain    numeric,
  training_load     numeric,                          -- TSS / Load
  power_load        numeric,
  hr_load           numeric,
  pace_load         numeric,
  trimp             numeric,
  intensity         numeric,                          -- IF w %
  avg_watts         numeric,
  np_watts          numeric,
  max_watts         numeric,
  kj                numeric,
  kj_above_ftp      numeric,
  calories          numeric,
  ftp               numeric,
  eftp              numeric,
  variability_index numeric,
  avg_hr            numeric,
  max_hr            numeric,
  lthr              numeric,
  decoupling        numeric,
  efficiency_factor numeric,
  hrrc              numeric,
  avg_speed         numeric,                          -- m/s
  gap_speed         numeric,                          -- m/s (Grade Adjusted Pace)
  avg_cadence       numeric,
  avg_stride        numeric,
  rpe               numeric,
  feel              numeric,
  ctl               numeric,
  atl               numeric,
  polarization      numeric,
  power_zone_times  jsonb,
  hr_zone_times     jsonb,
  pace_zone_times   jsonb,
  intervals         jsonb,                            -- icu_intervals (skrócone)
  paired_event_id   text,
  -- wyniki obliczeń aplikacji
  plan_id           text,
  realization_pct   numeric,                          -- % czasu w zakresach planu
  intervals_ok_pct  numeric,                          -- średnia realizacja interwałów
  interval_results  jsonb,                            -- [{n, planned, actual, in_range_pct}]
  analyzed_at       timestamptz,
  synced_at         timestamptz not null default now()
);
create index activities_athlete_day_idx on public.activities (athlete_id, day desc);

-- Przebiegi do wykresów (próbkowane co 5 s) – osobno, bo są duże
create table public.activity_streams (
  activity_id text primary key references public.activities (id) on delete cascade,
  athlete_id  uuid not null references public.profiles (id) on delete cascade,
  step_secs   integer not null default 5,
  streams     jsonb not null,                         -- {time:[], watts:[], heartrate:[], velocity:[], cadence:[]}
  created_at  timestamptz not null default now()
);

-- ---------- Wellness (dzienne) ----------
create table public.wellness (
  athlete_id      uuid not null references public.profiles (id) on delete cascade,
  day             date not null,
  hrv             numeric,
  resting_hr      numeric,
  sleep_secs      numeric,
  sleep_score     numeric,
  sleep_quality   numeric,                            -- 1 = świetnie … 4 = słabo
  weight          numeric,
  fatigue         numeric,                            -- 1 = niskie … 4 = bardzo duże
  soreness        numeric,
  stress          numeric,
  mood            numeric,
  motivation      numeric,
  readiness       numeric,
  menstrual_phase text,
  ctl             numeric,
  atl             numeric,
  ramp_rate       numeric,
  comments        text,
  synced_at       timestamptz not null default now(),
  primary key (athlete_id, day)
);

-- ---------- Plan z kalendarza intervals.icu ----------
create table public.planned_workouts (
  id                 text primary key,                -- id wydarzenia w intervals.icu
  athlete_id         uuid not null references public.profiles (id) on delete cascade,
  day                date not null,
  sport              text,
  name               text,
  description        text,
  moving_time        integer,
  training_load      numeric,
  workout_doc        jsonb,
  paired_activity_id text,
  synced_at          timestamptz not null default now()
);
create index planned_workouts_athlete_day_idx on public.planned_workouts (athlete_id, day);

-- ---------- Progi alertów (edytowalne) ----------
create table public.alert_rules (
  key         text primary key,
  name        text not null,
  enabled     boolean not null default true,
  threshold   numeric,
  unit        text,
  description text,
  for_sc      boolean not null default false,          -- czy trener motoryczny widzi ten alert
  sort        integer not null default 100,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles (id) on delete set null
);

insert into public.alert_rules (key, name, threshold, unit, description, for_sc, sort) values
  ('interval_realization', 'Realizacja interwału',            90, '% w zakresie', 'Alert, gdy interwał ma mniej niż próg % czasu w zakresie planu', true, 10),
  ('plan_deviation',       'Plan vs wykonanie (TSS, czas)',   10, '% odchylenia', 'Odchylenie obciążenia lub czasu treningu od planu', true, 20),
  ('workout_metric_dev',   'TSS, IF, NP, tempo, kadencja',    10, '% odchylenia', 'Odchylenie wskaźnika treningu od planu', false, 30),
  ('hrv_dev',              'HRV vs średnia 28 dni',           10, '% odchylenia', 'Spadek HRV poniżej średniej zawodnika z 28 dni', false, 40),
  ('load_dev',             'CTL / ATL / suma tygodnia',       10, '% odchylenia', 'Odchylenie od średniej zawodnika z 28 dni', true, 50),
  ('weight_dev',           'Waga',                             5, '% odchylenia', 'Odchylenie wagi od średniej z 28 dni', false, 60),
  ('decoupling',           'Decoupling ponad normę',          10, '% ponad normę', 'Dryf tętna większy od normy zawodnika (średnia 28 dni)', false, 70),
  ('rpe',                  'RPE',                              9, 'od (skala 1–10)', 'Bardzo ciężki trening wg zawodnika', true, 80),
  ('sleep',                'Sen',                              6, 'h – poniżej', 'Za krótki sen', false, 90),
  ('wellness_subjective',  'Jakość snu, zmęczenie, bolesność', 3, 'od (skala 1–4)', 'Ocena „słabo” / „duże” lub gorsza', false, 100);

-- ---------- Katalog wskaźników (z arkusza „Lista wskaźników”) ----------
create table public.metrics (
  key            text primary key,
  name           text not null,
  category       text not null,
  sport          text,
  description    text,
  show_coach     boolean not null default true,
  show_athlete   boolean not null default true,
  show_dashboard boolean not null default false,
  sort           integer not null default 100
);

insert into public.metrics (key, name, category, sport, description, show_coach, show_athlete, show_dashboard, sort) values
  ('moving_time','Czas ruchu','Podstawowe','Wszystkie','Czas faktycznego ruchu (bez postojów)',true,true,false,1),
  ('distance','Dystans','Podstawowe','Rower, bieg, pływanie','Pokonany dystans',true,true,false,2),
  ('elevation_gain','Przewyższenie','Podstawowe','Rower, bieg','Suma podejść w metrach',false,true,false,3),
  ('kj','Praca (kJ) / kalorie','Podstawowe','Rower','Wydatek energetyczny treningu',true,true,false,4),
  ('rpe','RPE – odczuwany wysiłek','Odczucia zawodnika','Wszystkie','Ocena trudności wpisana przez zawodnika (1–10)',true,true,false,5),
  ('feel','Samopoczucie (Feel)','Odczucia zawodnika','Wszystkie','Jak zawodnik czuł się na treningu',true,true,false,6),
  ('description','Notatka zawodnika','Odczucia zawodnika','Wszystkie','Komentarz zawodnika do treningu',true,true,false,7),
  ('training_load','Obciążenie treningowe (TSS / Load)','Obciążenie','Wszystkie','Jedna liczba na trening: czas × intensywność',true,true,true,8),
  ('load_split','Obciążenie z mocy / tętna / tempa','Obciążenie','Wszystkie','Rozbicie obciążenia według źródła danych',true,true,false,9),
  ('intensity','Intensywność (IF)','Obciążenie','Rower, bieg z mocą','Moc znormalizowana ÷ FTP – jak mocny był trening',true,true,false,10),
  ('trimp','TRIMP','Obciążenie','Wszystkie','Obciążenie liczone z tętna',false,false,false,11),
  ('ctl','Fitness (CTL)','Obciążenie','Wszystkie','Średnie obciążenie z 42 dni – poziom wytrenowania',true,true,true,12),
  ('atl','Zmęczenie (ATL)','Obciążenie','Wszystkie','Średnie obciążenie z 7 dni',true,true,false,13),
  ('tsb','Forma (TSB)','Obciążenie','Wszystkie','Fitness minus zmęczenie – świeżość',true,true,true,14),
  ('ramp_rate','Ramp rate','Obciążenie','Wszystkie','Tygodniowy przyrost fitness – tempo budowania formy',true,false,false,15),
  ('week_sum','Suma tygodnia (TSS, czas)','Obciążenie','Wszystkie','Łączne obciążenie i czas w tygodniu',true,false,false,16),
  ('avg_watts','Średnia moc','Moc','Rower, bieg z mocą','Średnia moc z treningu',true,true,false,17),
  ('np_watts','Moc znormalizowana (NP)','Moc','Rower, bieg z mocą','Moc ważona zmiennością – „koszt” treningu',true,true,false,18),
  ('max_watts','Moc maksymalna','Moc','Rower','Najwyższa chwilowa moc',true,true,false,19),
  ('w_per_kg','Moc na kg (W/kg)','Moc','Rower, bieg z mocą','Moc w przeliczeniu na masę ciała',false,false,false,20),
  ('ftp','FTP i eFTP','Moc','Rower, bieg z mocą','Ustawione FTP i FTP szacowane przez intervals.icu',true,true,false,21),
  ('variability_index','Variability Index (VI)','Moc','Rower','NP ÷ średnia moc – jak równo była jazda',true,false,false,22),
  ('kj_above_ftp','Praca powyżej FTP (kJ)','Moc','Rower','Ile pracy wykonano powyżej progu',true,false,false,23),
  ('wbal','W'' bal – maks. wyczerpanie','Moc','Rower','Ile rezerwy beztlenowej zużyto',true,false,false,24),
  ('power_curve','Krzywa mocy (5 s – 60 min)','Moc','Rower, bieg z mocą','Najlepsze moce na odcinkach, porównanie z 42/90 dni',true,false,false,25),
  ('power_zones','Czas w strefach mocy','Moc','Rower, bieg z mocą','Rozkład treningu na strefy Z1–Z7',true,true,false,26),
  ('sweet_spot','Czas w sweet spocie','Moc','Rower','Czas w zakresie ok. 84–97% FTP',false,false,false,27),
  ('hr','Średnie i maks. tętno','Tętno','Wszystkie','Tętno z treningu',true,true,false,28),
  ('hr_zones','Czas w strefach tętna','Tętno','Wszystkie','Rozkład treningu na strefy tętna',false,false,false,29),
  ('decoupling','Decoupling (dryf tętna)','Tętno','Rower, bieg','Wzrost tętna względem mocy/tempa – wytrzymałość tlenowa',true,false,false,30),
  ('efficiency_factor','Efficiency Factor (EF)','Tętno','Rower, bieg','Moc (lub tempo) ÷ tętno – ekonomia tlenowa',true,true,false,31),
  ('power_hr','Moc / tętno','Tętno','Rower','Ile watów na uderzenie serca',true,true,false,32),
  ('hrrc','HRRc – spadek tętna','Tętno','Wszystkie','Jak szybko tętno spada po wysiłku',true,true,false,33),
  ('lthr','Tętno progowe (LTHR)','Tętno','Wszystkie','Tętno na progu mleczanowym',false,true,false,34),
  ('pace','Średnie tempo','Tempo','Bieg','Tempo biegu (min/km)',true,true,false,35),
  ('gap','Tempo z korektą nachylenia (GAP)','Tempo','Bieg','Tempo przeliczone jak na płaskim',true,true,false,36),
  ('pace_zones','Czas w strefach tempa','Tempo','Bieg, pływanie','Rozkład treningu na strefy tempa',true,true,false,37),
  ('cadence','Kadencja','Tempo','Rower, bieg','Obroty korby lub kroki na minutę',true,true,false,38),
  ('stride','Długość kroku','Tempo','Bieg','Średnia długość kroku',true,true,false,39),
  ('swim_pace','Tempo na 100 m','Tempo','Pływanie','Tempo pływania',true,true,false,40),
  ('polarization','Indeks polaryzacji','Rozkład intensywności','Wszystkie','Proporcja treningu łatwego, średniego i ciężkiego',true,false,false,41),
  ('chart','Wykres przebiegu treningu','Interwały i plan','Wszystkie','Moc, tętno, tempo w czasie na tle planu',true,true,false,42),
  ('intervals_table','Tabela interwałów','Interwały i plan','Wszystkie','Każdy interwał: czas, moc/tempo, tętno, dryf',true,true,false,43),
  ('realization','Realizacja planu (%)','Interwały i plan','Wszystkie','Na ile trening zgadza się z planem',true,true,true,44),
  ('plan_vs_actual','Plan vs wykonanie (TSS, czas)','Interwały i plan','Wszystkie','Porównanie zaplanowanego i wykonanego obciążenia',true,true,true,45),
  ('interval_realization','Realizacja interwałów (% czasu w zakresie)','Interwały i plan','Wszystkie','100% = cały interwał w zakresie celu; 2% czasu poza zakresem = 98%',true,true,false,46),
  ('week_completion','Wykonanie treningów w tygodniu (%)','Interwały i plan','Wszystkie','Ile zaplanowanych treningów wykonano (do dziś i w całym tygodniu)',true,true,false,47),
  ('weight','Waga','Wellness (dzienne)','–','Masa ciała (dziennie)',true,true,false,48),
  ('resting_hr','Tętno spoczynkowe','Wellness (dzienne)','–','Poranne tętno spoczynkowe',true,true,false,49),
  ('hrv','HRV (RMSSD)','Wellness (dzienne)','–','Zmienność rytmu serca – wskaźnik regeneracji',true,true,true,50),
  ('sleep','Sen – czas','Wellness (dzienne)','–','Długość snu',true,true,false,51),
  ('sleep_quality','Jakość snu / wynik snu','Wellness (dzienne)','–','Ocena snu z zegarka lub wpisana ręcznie',true,true,false,52),
  ('fatigue','Zmęczenie (subiektywne)','Wellness (dzienne)','–','Ocena zawodnika w skali',true,true,false,53),
  ('soreness','Bolesność mięśni','Wellness (dzienne)','–','Ocena zawodnika w skali',true,true,false,54),
  ('stress','Stres','Wellness (dzienne)','–','Ocena zawodnika w skali',true,true,false,55),
  ('mood','Nastrój','Wellness (dzienne)','–','Ocena zawodnika w skali',true,true,false,56),
  ('motivation','Motywacja','Wellness (dzienne)','–','Ocena zawodnika w skali',true,true,false,57),
  ('readiness','Gotowość (readiness)','Wellness (dzienne)','–','Gotowość do treningu (z zegarka lub ręcznie)',false,false,false,58),
  ('menstrual_phase','Faza cyklu menstruacyjnego','Wellness (dzienne)','–','Faza cyklu (jeśli zawodniczka ją wpisuje)',true,true,false,59);

-- ---------- Alerty ----------
create table public.alerts (
  id          bigint generated always as identity primary key,
  athlete_id  uuid not null references public.profiles (id) on delete cascade,
  rule_key    text not null references public.alert_rules (key) on delete cascade,
  day         date not null,
  activity_id text references public.activities (id) on delete cascade,
  title       text not null,
  detail      text,
  severity    text not null default 'warn' check (severity in ('info', 'warn')),
  dedupe_key  text not null unique,                    -- jeden alert na zdarzenie
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null
);
create index alerts_open_idx on public.alerts (athlete_id, day desc) where resolved_at is null;

-- ---------- Stan synchronizacji ----------
create table public.sync_log (
  id          bigint generated always as identity primary key,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  trigger     text not null,                           -- manual / cron / webhook
  athletes    integer,
  activities  integer,
  requests    integer,
  error       text
);

-- =====================================================================
-- Uprawnienia: zapis tylko serwer; odczyt przez RLS
-- =====================================================================
revoke all on public.activities, public.activity_streams, public.wellness, public.planned_workouts,
  public.alert_rules, public.metrics, public.alerts, public.sync_log from anon, authenticated;

grant select on public.activities, public.activity_streams, public.wellness, public.planned_workouts,
  public.alert_rules, public.metrics, public.alerts, public.sync_log to authenticated;
grant update (enabled, threshold, for_sc, updated_by) on public.alert_rules to authenticated;
grant update (show_coach, show_athlete, show_dashboard) on public.metrics to authenticated;
grant update (resolved_at, resolved_by) on public.alerts to authenticated;

grant select, insert, update, delete on public.activities, public.activity_streams, public.wellness,
  public.planned_workouts, public.alert_rules, public.metrics, public.alerts, public.sync_log to service_role;
grant usage, select on all sequences in schema public to service_role;

alter table public.activities       enable row level security;
alter table public.activity_streams enable row level security;
alter table public.wellness         enable row level security;
alter table public.planned_workouts enable row level security;
alter table public.alert_rules      enable row level security;
alter table public.metrics          enable row level security;
alter table public.alerts           enable row level security;
alter table public.sync_log         enable row level security;

-- Treningi, przebiegi, plan: zawodnik swoje, trener główny wszystkie.
-- Trener motoryczny NIE czyta tych tabel – dostaje tylko obciążenie przez funkcję sc_load().
create policy activities_select on public.activities for select to authenticated
  using (athlete_id = auth.uid() or public.is_head_coach());
create policy activity_streams_select on public.activity_streams for select to authenticated
  using (athlete_id = auth.uid() or public.is_head_coach());
create policy planned_select on public.planned_workouts for select to authenticated
  using (athlete_id = auth.uid() or public.is_head_coach());

-- Wellness: zawodnik swoje, trener główny wszystkie (trener motoryczny – nigdy)
create policy wellness_select on public.wellness for select to authenticated
  using (athlete_id = auth.uid() or public.is_head_coach());

-- Alerty: trener główny wszystkie; zawodnik swoje; trener motoryczny tylko alerty oznaczone dla niego
create policy alerts_select on public.alerts for select to authenticated using (
  public.is_head_coach()
  or athlete_id = auth.uid()
  or (public.is_sc_coach_of(athlete_id)
      and exists (select 1 from public.alert_rules r where r.key = rule_key and r.for_sc))
);
create policy alerts_resolve on public.alerts for update to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());

-- Progi i wskaźniki: czytają zalogowani, zmienia trener główny
create policy alert_rules_select on public.alert_rules for select to authenticated using (true);
create policy alert_rules_update on public.alert_rules for update to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());
create policy metrics_select on public.metrics for select to authenticated using (true);
create policy metrics_update on public.metrics for update to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());

create policy sync_log_select on public.sync_log for select to authenticated using (public.is_head_coach());

-- =====================================================================
-- Obciążenie dla trenera motorycznego (i pulpitu): tylko sumy dzienne,
-- bez wellness, tętna i szczegółów treningu.
-- =====================================================================
create or replace function public.load_by_day(p_from date, p_to date)
returns table (athlete_id uuid, day date, actual_load numeric, actual_secs bigint, planned_load numeric, planned_secs bigint, sessions integer, planned_sessions integer)
language sql stable security definer set search_path = '' as $$
  with dostep as (
    select p.id
    from public.profiles p
    where p.role = 'athlete'
      and (p.id = auth.uid() or public.is_head_coach() or public.is_sc_coach_of(p.id))
  ),
  wyk as (
    select a.athlete_id, a.day, sum(a.training_load) l, sum(a.moving_time) s, count(*) n
    from public.activities a join dostep d on d.id = a.athlete_id
    where a.day between p_from and p_to
    group by 1, 2
  ),
  plan as (
    select w.athlete_id, w.day, sum(w.training_load) l, sum(w.moving_time) s, count(*) n
    from public.planned_workouts w join dostep d on d.id = w.athlete_id
    where w.day between p_from and p_to
    group by 1, 2
  )
  select coalesce(wyk.athlete_id, plan.athlete_id), coalesce(wyk.day, plan.day),
         wyk.l, wyk.s::bigint, plan.l, plan.s::bigint, coalesce(wyk.n, 0)::int, coalesce(plan.n, 0)::int
  from wyk full join plan on plan.athlete_id = wyk.athlete_id and plan.day = wyk.day
$$;

revoke all on function public.load_by_day(date, date) from public, anon;
grant execute on function public.load_by_day(date, date) to authenticated;

-- Profil zawodnika (tylko pola powiązania) – zapis przez serwer
grant update (intervals_athlete_id, intervals_name, intervals_linked_at, last_sync_at, sync_error)
  on public.athlete_profiles to service_role;
