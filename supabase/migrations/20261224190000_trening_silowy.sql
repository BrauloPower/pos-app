-- =====================================================================
-- Moduł „Trening siłowy”, etap 1: tabele, dostęp i biblioteka ćwiczeń.
-- Program siłowy układa trener motoryczny (dla przypisanych zawodników),
-- trener główny widzi i zmienia wszystko, zawodnik widzi własny program
-- (bez szkiców) i wpisuje wykonanie.
-- =====================================================================

-- ---------- Biblioteka ćwiczeń ----------
create table public.exercises (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (length(btrim(name)) between 1 and 120),
  video_url          text check (video_url is null or (video_url ~ '^https://' and length(video_url) <= 500)),
  muscle_group       text check (muscle_group is null or length(muscle_group) <= 60),
  equipment          text check (equipment is null or length(equipment) <= 60),
  technique          text check (technique is null or length(technique) <= 2000),
  progression_group  text not null default 'brak' check (progression_group in ('gorna', 'dolna', 'brak')), -- do podpowiedzi ciężaru
  easier_exercise_id uuid references public.exercises (id) on delete set null,
  harder_exercise_id uuid references public.exercises (id) on delete set null,
  archived_at        timestamptz,
  created_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (easier_exercise_id is distinct from id and harder_exercise_id is distinct from id)
);
-- jedno ćwiczenie = jedna pozycja (bez względu na wielkość liter i zbędne spacje), także w archiwum
create unique index exercises_nazwa_uniq on public.exercises (lower(regexp_replace(btrim(name), '\s+', ' ', 'g')));
create index exercises_latwiejsze_idx on public.exercises (easier_exercise_id);
create index exercises_trudniejsze_idx on public.exercises (harder_exercise_id);

-- ---------- Rozgrzewki ----------
create table public.warmup_templates (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) between 1 and 120),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.warmup_items (
  id          uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.warmup_templates (id) on delete cascade,
  position    integer not null default 0,
  exercise_id uuid not null references public.exercises (id),
  quantity    text check (quantity is null or length(quantity) <= 60),
  tempo       text check (tempo is null or tempo ~ '^[0-9X]{4}$'),
  note        text check (note is null or length(note) <= 500)
);
create index warmup_items_szablon_idx on public.warmup_items (template_id, position);
create index warmup_items_cwiczenie_idx on public.warmup_items (exercise_id);

-- ---------- Programy (cykle) i szablony ----------
create table public.programs (
  id                 uuid primary key default gen_random_uuid(),
  athlete_id         uuid references public.profiles (id) on delete cascade, -- puste = szablon
  is_template        boolean not null default false,
  source_template_id uuid references public.programs (id) on delete set null, -- z którego szablonu skopiowano
  name               text not null check (length(btrim(name)) between 1 and 120),
  goal               text check (goal is null or length(goal) <= 500),
  notes              text check (notes is null or length(notes) <= 4000),
  cycle_weeks        integer not null default 4 check (cycle_weeks between 1 and 26),
  sessions_per_cycle integer check (sessions_per_cycle between 1 and 60),
  status             text not null default 'szkic' check (status in ('szkic', 'aktywny', 'zakonczony')),
  start_date         date, -- pierwszy dzień tygodnia 1; od niego liczą się tygodnie cyklu
  coach_id           uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (is_template = (athlete_id is null)),
  check (is_template or status = 'szkic' or start_date is not null)
);
create index programs_zawodnik_idx on public.programs (athlete_id, start_date desc);
create index programs_trener_idx on public.programs (coach_id);
create index programs_zrodlo_idx on public.programs (source_template_id);

create table public.program_sessions (
  id                 uuid primary key default gen_random_uuid(),
  program_id         uuid not null references public.programs (id) on delete cascade,
  label              text not null check (length(btrim(label)) between 1 and 40),
  position           integer not null default 0,
  warmup_template_id uuid references public.warmup_templates (id)
);
create index program_sessions_program_idx on public.program_sessions (program_id, position);
create index program_sessions_rozgrzewka_idx on public.program_sessions (warmup_template_id);

create table public.session_exercises (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references public.program_sessions (id) on delete cascade,
  position       integer not null default 0,
  superset_group integer check (superset_group > 0), -- ten sam numer = superseria (2a, 2b)
  exercise_id    uuid not null references public.exercises (id),
  sets           integer not null check (sets between 1 and 30),
  reps_min       integer not null check (reps_min between 1 and 10000),
  reps_max       integer not null check (reps_max between 1 and 10000),
  unit           text not null default 'reps' check (unit in ('reps', 'seconds', 'meters')),
  per_side       boolean not null default false,
  tempo          text check (tempo is null or tempo ~ '^[0-9X]{4}$'),
  rest_min_s     integer check (rest_min_s between 0 and 1800),
  rest_max_s     integer check (rest_max_s between 0 and 1800),
  note           text check (note is null or length(note) <= 500),
  replaces_id    uuid references public.session_exercises (id) on delete set null, -- poprzednia wersja wiersza
  retired_at     timestamptz, -- wycofana wersja: zostaje dla historii, zawodnik jej nie wykonuje
  check (reps_max >= reps_min),
  check (rest_max_s is null or (rest_min_s is not null and rest_max_s >= rest_min_s))
);
create index session_exercises_sesja_idx on public.session_exercises (session_id, position);
create index session_exercises_cwiczenie_idx on public.session_exercises (exercise_id);
create index session_exercises_wersja_idx on public.session_exercises (replaces_id);

create table public.week_targets (
  session_exercise_id uuid not null references public.session_exercises (id) on delete cascade,
  week_no             integer not null check (week_no between 1 and 26),
  target_load         numeric(6, 2) check (target_load between 0 and 1000), -- kg
  target_rpe          numeric(3, 1) check (target_rpe between 1 and 10),
  primary key (session_exercise_id, week_no)
);

-- ---------- Wykonanie ----------
create table public.workout_logs (
  id                 uuid primary key default gen_random_uuid(), -- może nadać telefon (zapis bez zasięgu)
  athlete_id         uuid not null references public.profiles (id) on delete cascade,
  program_session_id uuid not null references public.program_sessions (id),
  week_no            integer not null check (week_no between 1 and 26),
  performed_at       timestamptz not null default now(),
  feeling            integer check (feeling between 1 and 10),     -- samopoczucie przed treningiem, 10 = najlepsze
  rpe                numeric(3, 1) check (rpe between 1 and 10),
  athlete_note       text check (athlete_note is null or length(athlete_note) <= 2000),
  status             text not null default 'w_trakcie' check (status in ('w_trakcie', 'zakonczony', 'pominiety')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (program_session_id, week_no)
);
create index workout_logs_zawodnik_idx on public.workout_logs (athlete_id, performed_at desc);

create table public.set_logs (
  id                  uuid primary key default gen_random_uuid(),
  workout_log_id      uuid not null references public.workout_logs (id) on delete cascade,
  session_exercise_id uuid not null references public.session_exercises (id),
  exercise_id         uuid not null references public.exercises (id), -- faktycznie wykonane (np. łatwiejszy wariant)
  set_no              integer not null check (set_no between 1 and 50),
  reps                integer check (reps between 0 and 10000),
  load_kg             numeric(6, 2) check (load_kg between 0 and 1000),
  seconds             integer check (seconds between 0 and 36000),
  meters              numeric(8, 2) check (meters between 0 and 100000),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (workout_log_id, session_exercise_id, set_no) -- ponowna wysyłka z telefonu nie dubluje serii
);
create index set_logs_pozycja_idx on public.set_logs (session_exercise_id);
create index set_logs_cwiczenie_idx on public.set_logs (exercise_id);

create table public.log_comments (
  id             bigint generated always as identity primary key,
  workout_log_id uuid not null references public.workout_logs (id) on delete cascade,
  author_id      uuid not null references public.profiles (id) on delete cascade,
  body           text not null check (length(btrim(body)) between 1 and 2000),
  created_at     timestamptz not null default now()
);
create index log_comments_wpis_idx on public.log_comments (workout_log_id, created_at);
create index log_comments_autor_idx on public.log_comments (author_id);

create trigger exercises_touch before update on public.exercises for each row execute function public.touch_updated_at();
create trigger warmup_templates_touch before update on public.warmup_templates for each row execute function public.touch_updated_at();
create trigger programs_touch before update on public.programs for each row execute function public.touch_updated_at();
create trigger workout_logs_touch before update on public.workout_logs for each row execute function public.touch_updated_at();
create trigger set_logs_touch before update on public.set_logs for each row execute function public.touch_updated_at();

-- =====================================================================
-- Funkcje pomocnicze do RLS (security definer = bez rekurencji polityk)
-- =====================================================================

-- Trener może zmieniać program: główny każdy; motoryczny – przypisanych zawodników i własne szablony
create or replace function public.program_trenera(p_program uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_head_coach() or exists (
    select 1 from public.programs p
    where p.id = p_program
      and case when p.is_template then p.coach_id = auth.uid() and public.my_role() = 'sc_coach'
               else public.is_sc_coach_of(p.athlete_id) end
  )
$$;

-- Zawodnik widzi własny program, ale nie szkic
create or replace function public.program_zawodnika(p_program uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.programs p
    where p.id = p_program and p.athlete_id = auth.uid() and p.status <> 'szkic'
  )
$$;

create or replace function public.program_sesji(p_session uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select program_id from public.program_sessions where id = p_session
$$;

create or replace function public.program_pozycji(p_pozycja uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select s.program_id from public.session_exercises e join public.program_sessions s on s.id = e.session_id where e.id = p_pozycja
$$;

-- Rozgrzewka: trener główny każda, trener motoryczny własna oraz użyta w programie, który prowadzi; zawodnik z własnego programu
create or replace function public.rozgrzewka_widoczna(p_szablon uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_head_coach()
    or exists (select 1 from public.warmup_templates t where t.id = p_szablon and t.created_by = auth.uid() and public.my_role() = 'sc_coach')
    or exists (
      select 1 from public.program_sessions s join public.programs p on p.id = s.program_id
      where s.warmup_template_id = p_szablon and p.athlete_id is not null
        and ((p.athlete_id = auth.uid() and p.status <> 'szkic') or public.is_sc_coach_of(p.athlete_id))
    )
$$;
create or replace function public.rozgrzewka_trenera(p_szablon uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_head_coach()
    or exists (select 1 from public.warmup_templates t where t.id = p_szablon and t.created_by = auth.uid() and public.my_role() = 'sc_coach')
$$;

-- Ćwiczenia zawodnika: z jego programów i rozgrzewek, ich warianty oraz to, co już wykonał
create or replace function public.moje_cwiczenia()
returns setof uuid language sql stable security definer set search_path = '' as $$
  with moje as (
    select s.id, s.warmup_template_id
    from public.programs p join public.program_sessions s on s.program_id = p.id
    where p.athlete_id = auth.uid() and p.status <> 'szkic'
  ),
  uzyte as (
    select e.exercise_id as id from public.session_exercises e join moje m on m.id = e.session_id
    union
    select w.exercise_id from public.warmup_items w join moje m on m.warmup_template_id = w.template_id
    union
    select l.exercise_id from public.set_logs l join public.workout_logs g on g.id = l.workout_log_id where g.athlete_id = auth.uid()
  )
  select id from uzyte
  union select x.easier_exercise_id from public.exercises x join uzyte u on u.id = x.id where x.easier_exercise_id is not null
  union select x.harder_exercise_id from public.exercises x join uzyte u on u.id = x.id where x.harder_exercise_id is not null
$$;

-- Wpis z treningu: kto może czytać i czy zawodnik może go jeszcze poprawiać.
-- Do końca tygodnia cyklu, a przy uzupełnianiu zaległej sesji przez 2 dni od jej wpisania.
create or replace function public.wpis_widoczny(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workout_logs g
    where g.id = p_log and (g.athlete_id = auth.uid() or public.is_head_coach() or public.is_sc_coach_of(g.athlete_id))
  )
$$;
create or replace function public.wpis_otwarty(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.workout_logs g
    join public.program_sessions s on s.id = g.program_session_id
    join public.programs p on p.id = s.program_id
    where g.id = p_log and g.athlete_id = auth.uid() and p.status <> 'szkic'
      and ((now() at time zone 'Europe/Warsaw')::date < p.start_date + 7 * g.week_no or g.created_at > now() - interval '2 days')
  )
$$;

-- =====================================================================
-- Spójność danych
-- =====================================================================

-- Programu nie przepina się na inną osobę (kopiuje się go), a autora zmienia tylko trener główny
create or replace function public.programs_ochrona()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.athlete_id is distinct from old.athlete_id or new.is_template is distinct from old.is_template then
    raise exception 'Programu nie można przenieść na innego zawodnika. Skopiuj go.';
  end if;
  if new.coach_id is distinct from old.coach_id and public.my_role() = 'sc_coach' then
    new.coach_id := old.coach_id;
  end if;
  return new;
end $$;
create trigger programs_ochrona before update on public.programs for each row execute function public.programs_ochrona();

-- Wpis z treningu należy do zawodnika z programu i do tygodnia z cyklu
create or replace function public.workout_logs_spojnosc()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_athlete uuid;
  v_tygodnie integer;
begin
  if tg_op = 'UPDATE' then
    if new.athlete_id is distinct from old.athlete_id or new.program_session_id is distinct from old.program_session_id
       or new.week_no is distinct from old.week_no then
      raise exception 'Wpisu nie można przenieść do innej sesji.';
    end if;
    new.created_at := old.created_at;
    return new;
  end if;
  select p.athlete_id, p.cycle_weeks into v_athlete, v_tygodnie
  from public.program_sessions s join public.programs p on p.id = s.program_id where s.id = new.program_session_id;
  if v_athlete is null or v_athlete <> new.athlete_id then
    raise exception 'Ta sesja nie należy do programu zawodnika.';
  end if;
  if new.week_no > v_tygodnie then
    raise exception 'Cykl ma tylko % tyg.', v_tygodnie;
  end if;
  new.created_at := now(); -- od tej chwili liczy się czas na poprawki
  return new;
end $$;
create trigger workout_logs_spojnosc before insert or update on public.workout_logs for each row execute function public.workout_logs_spojnosc();

-- Seria dotyczy ćwiczenia z tej samej sesji; wykonane może być zaplanowane albo jego wariant
create or replace function public.set_logs_spojnosc()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_plan uuid;
begin
  if tg_op = 'UPDATE' then
    if new.workout_log_id is distinct from old.workout_log_id or new.session_exercise_id is distinct from old.session_exercise_id then
      raise exception 'Serii nie można przenieść do innego ćwiczenia.';
    end if;
    if new.exercise_id = old.exercise_id then return new; end if;
  end if;
  select e.exercise_id into v_plan
  from public.session_exercises e join public.workout_logs g on g.program_session_id = e.session_id
  where e.id = new.session_exercise_id and g.id = new.workout_log_id;
  if v_plan is null then
    raise exception 'To ćwiczenie nie należy do tej sesji.';
  end if;
  new.exercise_id := coalesce(new.exercise_id, v_plan);
  if new.exercise_id <> v_plan and not exists (
    select 1 from public.exercises x where x.id = v_plan and new.exercise_id in (x.easier_exercise_id, x.harder_exercise_id)
  ) then
    raise exception 'To nie jest wariant zaplanowanego ćwiczenia.';
  end if;
  return new;
end $$;
create trigger set_logs_spojnosc before insert or update on public.set_logs for each row execute function public.set_logs_spojnosc();

revoke all on function public.programs_ochrona(), public.workout_logs_spojnosc(), public.set_logs_spojnosc() from public, anon, authenticated;
revoke all on function public.program_trenera(uuid), public.program_zawodnika(uuid), public.program_sesji(uuid), public.program_pozycji(uuid),
  public.rozgrzewka_widoczna(uuid), public.rozgrzewka_trenera(uuid), public.moje_cwiczenia(), public.wpis_widoczny(uuid), public.wpis_otwarty(uuid)
  from public, anon;
grant execute on function public.program_trenera(uuid), public.program_zawodnika(uuid), public.program_sesji(uuid), public.program_pozycji(uuid),
  public.rozgrzewka_widoczna(uuid), public.rozgrzewka_trenera(uuid), public.moje_cwiczenia(), public.wpis_widoczny(uuid), public.wpis_otwarty(uuid)
  to authenticated;

-- =====================================================================
-- Uprawnienia
-- =====================================================================
revoke all on public.exercises, public.warmup_templates, public.warmup_items, public.programs, public.program_sessions,
  public.session_exercises, public.week_targets, public.workout_logs, public.set_logs, public.log_comments from anon, authenticated;

grant select, delete on public.exercises to authenticated;
grant insert (name, video_url, muscle_group, equipment, technique, progression_group, easier_exercise_id, harder_exercise_id, archived_at, created_by),
      update (name, video_url, muscle_group, equipment, technique, progression_group, easier_exercise_id, harder_exercise_id, archived_at)
  on public.exercises to authenticated;
grant select, insert, update, delete on public.warmup_templates, public.warmup_items, public.programs, public.program_sessions,
  public.session_exercises, public.week_targets, public.workout_logs, public.set_logs to authenticated;
grant select, insert, delete on public.log_comments to authenticated;
grant select, insert, update, delete on public.exercises, public.warmup_templates, public.warmup_items, public.programs, public.program_sessions,
  public.session_exercises, public.week_targets, public.workout_logs, public.set_logs, public.log_comments to service_role;

alter table public.exercises         enable row level security;
alter table public.warmup_templates  enable row level security;
alter table public.warmup_items      enable row level security;
alter table public.programs          enable row level security;
alter table public.program_sessions  enable row level security;
alter table public.session_exercises enable row level security;
alter table public.week_targets      enable row level security;
alter table public.workout_logs      enable row level security;
alter table public.set_logs          enable row level security;
alter table public.log_comments      enable row level security;

-- =====================================================================
-- RLS
-- =====================================================================

-- Ćwiczenia: kadra dodaje, zmienia i archiwizuje; usuwa trener główny (użytego ćwiczenia nie da się usunąć)
create policy cwiczenia_select on public.exercises for select to authenticated
  using ((select public.my_role()) in ('head_coach', 'sc_coach') or id in (select public.moje_cwiczenia()));
create policy cwiczenia_insert on public.exercises for insert to authenticated
  with check ((select public.my_role()) in ('head_coach', 'sc_coach') and created_by = (select auth.uid()));
create policy cwiczenia_update on public.exercises for update to authenticated
  using ((select public.my_role()) in ('head_coach', 'sc_coach')) with check ((select public.my_role()) in ('head_coach', 'sc_coach'));
create policy cwiczenia_delete on public.exercises for delete to authenticated
  using ((select public.is_head_coach()));

-- Rozgrzewki
create policy rozgrzewki_select on public.warmup_templates for select to authenticated
  using (created_by = (select auth.uid()) or public.rozgrzewka_widoczna(id));
create policy rozgrzewki_insert on public.warmup_templates for insert to authenticated
  with check ((select public.my_role()) in ('head_coach', 'sc_coach') and created_by = (select auth.uid()));
create policy rozgrzewki_update on public.warmup_templates for update to authenticated
  using (public.rozgrzewka_trenera(id))
  with check ((select public.is_head_coach()) or created_by = (select auth.uid()));
create policy rozgrzewki_delete on public.warmup_templates for delete to authenticated
  using (public.rozgrzewka_trenera(id));
create policy rozgrzewki_pozycje_select on public.warmup_items for select to authenticated
  using (public.rozgrzewka_widoczna(template_id));
create policy rozgrzewki_pozycje_zapis on public.warmup_items for all to authenticated
  using (public.rozgrzewka_trenera(template_id)) with check (public.rozgrzewka_trenera(template_id));

-- Programy: warunki wprost na wierszu, żeby działał też odczyt zaraz po dodaniu
create policy programy_select on public.programs for select to authenticated using (
  (select public.is_head_coach())
  or (athlete_id = (select auth.uid()) and status <> 'szkic')
  or (is_template and coach_id = (select auth.uid()) and (select public.my_role()) = 'sc_coach')
  or (athlete_id is not null and public.is_sc_coach_of(athlete_id))
);
create policy programy_insert on public.programs for insert to authenticated with check (
  coach_id = (select auth.uid())
  and ((select public.is_head_coach())
    or (is_template and (select public.my_role()) = 'sc_coach')
    or (athlete_id is not null and public.is_sc_coach_of(athlete_id)))
);
create policy programy_update on public.programs for update to authenticated
  using (public.program_trenera(id)) with check (public.program_trenera(id));
create policy programy_delete on public.programs for delete to authenticated using (public.program_trenera(id));

create policy sesje_select on public.program_sessions for select to authenticated
  using (public.program_trenera(program_id) or public.program_zawodnika(program_id));
create policy sesje_zapis on public.program_sessions for all to authenticated
  using (public.program_trenera(program_id))
  with check (public.program_trenera(program_id) and (warmup_template_id is null or public.rozgrzewka_widoczna(warmup_template_id)));

create policy pozycje_select on public.session_exercises for select to authenticated
  using (public.program_trenera(public.program_sesji(session_id)) or public.program_zawodnika(public.program_sesji(session_id)));
create policy pozycje_zapis on public.session_exercises for all to authenticated
  using (public.program_trenera(public.program_sesji(session_id))) with check (public.program_trenera(public.program_sesji(session_id)));

create policy cele_select on public.week_targets for select to authenticated
  using (public.program_trenera(public.program_pozycji(session_exercise_id)) or public.program_zawodnika(public.program_pozycji(session_exercise_id)));
create policy cele_zapis on public.week_targets for all to authenticated
  using (public.program_trenera(public.program_pozycji(session_exercise_id)))
  with check (public.program_trenera(public.program_pozycji(session_exercise_id)));

-- Wykonanie: zawodnik wpisuje swoje; trener motoryczny czyta u przypisanych (tylko treningi siłowe z tego modułu);
-- trener główny może poprawić. Samopoczucie, RPE i uwagi wymagają zgody na dane o zdrowiu.
create policy wpisy_select on public.workout_logs for select to authenticated using (
  athlete_id = (select auth.uid()) or (select public.is_head_coach()) or public.is_sc_coach_of(athlete_id)
);
create policy wpisy_insert on public.workout_logs for insert to authenticated with check (
  (select public.is_head_coach())
  or (athlete_id = (select auth.uid()) and public.program_zawodnika(public.program_sesji(program_session_id))
      and ((feeling is null and rpe is null and athlete_note is null) or public.ma_zgode_zdrowie((select auth.uid()))))
);
create policy wpisy_update on public.workout_logs for update to authenticated
  using ((select public.is_head_coach()) or public.wpis_otwarty(id))
  with check (
    (select public.is_head_coach())
    or (athlete_id = (select auth.uid())
        and ((feeling is null and rpe is null and athlete_note is null) or public.ma_zgode_zdrowie((select auth.uid()))))
  );
create policy wpisy_delete on public.workout_logs for delete to authenticated using ((select public.is_head_coach()));

create policy serie_select on public.set_logs for select to authenticated using (public.wpis_widoczny(workout_log_id));
create policy serie_zapis on public.set_logs for all to authenticated
  using ((select public.is_head_coach()) or public.wpis_otwarty(workout_log_id))
  with check ((select public.is_head_coach()) or public.wpis_otwarty(workout_log_id));

-- Uwagi i odpowiedzi pod sesją: bez edycji; usuwa trener główny
create policy uwagi_select on public.log_comments for select to authenticated using (public.wpis_widoczny(workout_log_id));
create policy uwagi_insert on public.log_comments for insert to authenticated with check (
  author_id = (select auth.uid()) and public.wpis_widoczny(workout_log_id)
  and ((select public.my_role()) <> 'athlete' or public.ma_zgode_zdrowie((select auth.uid())))
);
create policy uwagi_delete on public.log_comments for delete to authenticated using ((select public.is_head_coach()));
