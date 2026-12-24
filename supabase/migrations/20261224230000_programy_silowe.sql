-- =====================================================================
-- Moduł „Trening siłowy”, etap 2: układanie programów.
-- Ciężar w kilogramach albo w % maksimum, maksima zawodników, inne serie
-- w wybranym tygodniu, zapis całego programu w jednej transakcji
-- i sesje programu w kalendarzu.
-- =====================================================================

-- ---------- Programy: nowe pola ----------
alter table public.program_sessions
  add column minutes     integer check (minutes between 5 and 600),  -- planowany czas sesji
  add column tss         integer check (tss between 0 and 1000),     -- planowane obciążenie sesji
  add column weekday     smallint check (weekday between 1 and 7),   -- 1 = poniedziałek
  add column archived_at timestamptz;                                -- usunięta z trwającego cyklu, zostaje dla historii

alter table public.session_exercises
  add column load_unit  text not null default 'kg' check (load_unit in ('kg', 'procent')),
  add column created_at timestamptz not null default now();

alter table public.week_targets
  add column target_pct numeric(5, 2) check (target_pct between 1 and 150), -- % maksimum zawodnika
  add column sets       integer check (sets between 1 and 30),              -- puste = jak w całym cyklu
  add column reps_min   integer check (reps_min between 1 and 10000),
  add column reps_max   integer check (reps_max between 1 and 10000),
  add constraint week_targets_powtorzenia check ((reps_min is null) = (reps_max is null) and (reps_min is null or reps_max >= reps_min));

-- ---------- Maksima zawodników ----------
create table public.exercise_maxes (
  id          uuid primary key default gen_random_uuid(),
  athlete_id  uuid not null references public.profiles (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id),
  max_kg      numeric(6, 2) not null check (max_kg > 0 and max_kg <= 1000),
  from_load   numeric(6, 2) check (from_load > 0 and from_load <= 1000), -- oszacowane z serii, np. 100 kg × 5
  from_reps   integer check (from_reps between 1 and 12),
  day         date not null default ((now() at time zone 'Europe/Warsaw')::date),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (athlete_id, exercise_id, day),
  check ((from_load is null) = (from_reps is null))
);
create index exercise_maxes_cwiczenie_idx on public.exercise_maxes (exercise_id);
create index exercise_maxes_autor_idx on public.exercise_maxes (created_by);

revoke all on public.exercise_maxes from anon, authenticated;
grant select, insert, update, delete on public.exercise_maxes to authenticated, service_role;
alter table public.exercise_maxes enable row level security;
create policy maksima_select on public.exercise_maxes for select to authenticated using (
  athlete_id = (select auth.uid()) or (select public.is_head_coach()) or public.is_sc_coach_of(athlete_id)
);
create policy maksima_insert on public.exercise_maxes for insert to authenticated with check (
  created_by = (select auth.uid()) and ((select public.is_head_coach()) or public.is_sc_coach_of(athlete_id))
);
create policy maksima_update on public.exercise_maxes for update to authenticated
  using ((select public.is_head_coach()) or public.is_sc_coach_of(athlete_id))
  with check (created_by = (select auth.uid()) and ((select public.is_head_coach()) or public.is_sc_coach_of(athlete_id)));
create policy maksima_delete on public.exercise_maxes for delete to authenticated
  using ((select public.is_head_coach()) or public.is_sc_coach_of(athlete_id));

-- ---------- Sesje programu w kalendarzu ----------
alter table public.plan_items
  add column program_session_id uuid references public.program_sessions (id) on delete set null,
  add column program_week       integer check (program_week between 1 and 26);
create unique index plan_items_program_uniq on public.plan_items (program_session_id, program_week) where program_session_id is not null;

-- Sesja z programu należy do tego samego zawodnika. Trening przeniesiony innej osobie traci powiązanie.
create or replace function public.plan_program_spojnosc()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_athlete uuid;
begin
  if new.program_session_id is null then
    new.program_week := null;
    return new;
  end if;
  select p.athlete_id into v_athlete
  from public.program_sessions s join public.programs p on p.id = s.program_id where s.id = new.program_session_id;
  if v_athlete is distinct from new.athlete_id then
    if tg_op = 'INSERT' then
      raise exception 'Ta sesja nie należy do programu zawodnika.';
    end if;
    new.program_session_id := null;
    new.program_week := null;
  elsif new.program_week is null then
    raise exception 'Brak numeru tygodnia cyklu.';
  end if;
  return new;
end $$;
revoke all on function public.plan_program_spojnosc() from public, anon, authenticated;
create trigger plan_items_program_spojnosc before insert or update of athlete_id, program_session_id, program_week on public.plan_items
  for each row execute function public.plan_program_spojnosc();

-- ---------- Zapis w jednej transakcji ----------
-- Funkcje działają z prawami zalogowanej osoby (security invoker), więc obowiązują te same reguły RLS.

-- Terminy: nowe sesje w kalendarzu i odświeżenie już wpisanych
create or replace function public.zapisz_sesje_programu(p_program uuid, p_plan jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  x jsonb;
  v_athlete uuid;
  v_sesja uuid;
  v_ile integer := 0;
begin
  select athlete_id into v_athlete from public.programs where id = p_program;
  if v_athlete is null then
    raise exception 'Nie znaleziono programu zawodnika.';
  end if;
  for x in select value from jsonb_array_elements(coalesce(p_plan, '[]'::jsonb)) loop
    v_sesja := (x ->> 'sesja_id')::uuid;
    if not exists (select 1 from public.program_sessions s where s.id = v_sesja and s.program_id = p_program) then
      raise exception 'Sesja nie należy do tego programu.';
    end if;
    if x ->> 'id' is not null then
      update public.plan_items i set
        day = coalesce((x ->> 'day')::date, i.day),
        name = coalesce(x ->> 'name', i.name),
        description = case when x ? 'description' then x ->> 'description' else i.description end,
        exercises = coalesce(x -> 'exercises', i.exercises),
        duration_secs = case when x ? 'duration_secs' then (x ->> 'duration_secs')::integer else i.duration_secs end,
        tss_est = case when x ? 'tss_est' then (x ->> 'tss_est')::numeric else i.tss_est end,
        updated_at = now()
      where i.id = (x ->> 'id')::uuid and i.program_session_id = v_sesja;
      if not found then
        raise exception 'Trening zniknął z kalendarza. Odśwież stronę.';
      end if;
    else
      insert into public.plan_items (athlete_id, day, sport, name, description, steps, exercises, duration_secs, tss_est, motor, created_by, sort, program_session_id, program_week)
      values (v_athlete, (x ->> 'day')::date, 'WeightTraining', x ->> 'name', x ->> 'description', '[]'::jsonb, coalesce(x -> 'exercises', '[]'::jsonb),
              (x ->> 'duration_secs')::integer, (x ->> 'tss_est')::numeric, true, auth.uid(), 50, v_sesja, (x ->> 'tydzien')::integer);
    end if;
    v_ile := v_ile + 1;
  end loop;
  return v_ile;
end $$;

-- Cały program: nagłówek, sesje, ćwiczenia, cele tygodni i (dla zawodnika) terminy w kalendarzu.
-- W trwającym cyklu zmienione ćwiczenie dostaje nową wersję wiersza, a stara zostaje dla historii.
create or replace function public.zapisz_program(p jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := (p ->> 'id')::uuid;
  v public.programs;
  v_start_dnia timestamptz := date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw';
  v_trwa boolean := false;
  s record;
  w record;
  v_sesja uuid;
  v_sesje uuid[] := '{}';
  v_poz uuid;
  v_pozycje uuid[];
  v_stara public.session_exercises;
  v_nowa public.session_exercises;
begin
  if v_id is null then
    insert into public.programs (athlete_id, is_template, source_template_id, name, goal, notes, cycle_weeks, status, start_date, coach_id)
    values ((p ->> 'athlete_id')::uuid, (p ->> 'athlete_id') is null, (p ->> 'source_template_id')::uuid, p ->> 'name', p ->> 'goal', p ->> 'notes',
            (p ->> 'cycle_weeks')::integer, coalesce(p ->> 'status', 'szkic'), (p ->> 'start_date')::date, auth.uid())
    returning * into v;
    v_id := v.id;
  else
    select * into v from public.programs where id = v_id for update;
    if not found then
      raise exception 'Nie znaleziono programu.';
    end if;
    if p ->> 'updated_at' is not null and v.updated_at <> (p ->> 'updated_at')::timestamptz then
      raise exception 'Ten program zmienił w międzyczasie ktoś inny. Odśwież stronę i wprowadź zmiany jeszcze raz.';
    end if;
    v_trwa := not v.is_template and v.status <> 'szkic' and v.start_date <= (now() at time zone 'Europe/Warsaw')::date;
    update public.programs set
      name = p ->> 'name', goal = p ->> 'goal', notes = p ->> 'notes', cycle_weeks = (p ->> 'cycle_weeks')::integer,
      status = coalesce(p ->> 'status', status), start_date = coalesce((p ->> 'start_date')::date, start_date)
    where id = v_id;
  end if;

  for s in select value as d, ordinality as nr from jsonb_array_elements(p -> 'sesje') with ordinality loop
    v_sesja := (s.d ->> 'id')::uuid;
    if v_sesja is null then
      insert into public.program_sessions (program_id, label, position, warmup_template_id, minutes, tss, weekday)
      values (v_id, s.d ->> 'label', s.nr, (s.d ->> 'warmup_template_id')::uuid, (s.d ->> 'minutes')::integer, (s.d ->> 'tss')::integer, (s.d ->> 'weekday')::smallint)
      returning id into v_sesja;
    else
      update public.program_sessions set
        label = s.d ->> 'label', position = s.nr, warmup_template_id = (s.d ->> 'warmup_template_id')::uuid,
        minutes = (s.d ->> 'minutes')::integer, tss = (s.d ->> 'tss')::integer, weekday = (s.d ->> 'weekday')::smallint
      where id = v_sesja and program_id = v_id and archived_at is null;
      if not found then
        raise exception 'Program zmienił się w międzyczasie. Odśwież stronę.';
      end if;
    end if;
    v_sesje := v_sesje || v_sesja;

    v_pozycje := '{}';
    for w in select value as d, ordinality as nr from jsonb_array_elements(s.d -> 'pozycje') with ordinality loop
      v_nowa := jsonb_populate_record(null::public.session_exercises, w.d - 'id' - 'cele');
      v_poz := (w.d ->> 'id')::uuid;
      if v_poz is not null then
        select * into v_stara from public.session_exercises where id = v_poz and session_id = v_sesja and retired_at is null;
        if not found then
          raise exception 'Program zmienił się w międzyczasie. Odśwież stronę.';
        end if;
        if ((v_trwa and v_stara.created_at < v_start_dnia) or exists (select 1 from public.set_logs l where l.session_exercise_id = v_poz))
           and (v_stara.exercise_id, v_stara.sets, v_stara.reps_min, v_stara.reps_max, v_stara.unit, v_stara.per_side, v_stara.tempo, v_stara.rest_min_s, v_stara.rest_max_s, v_stara.note, v_stara.load_unit)
               is distinct from
               (v_nowa.exercise_id, v_nowa.sets, v_nowa.reps_min, v_nowa.reps_max, v_nowa.unit, v_nowa.per_side, v_nowa.tempo, v_nowa.rest_min_s, v_nowa.rest_max_s, v_nowa.note, v_nowa.load_unit)
        then
          update public.session_exercises set retired_at = now() where id = v_poz;
          v_nowa.replaces_id := v_poz;
          v_poz := null;
        else
          update public.session_exercises set
            position = w.nr, superset_group = v_nowa.superset_group, exercise_id = v_nowa.exercise_id, sets = v_nowa.sets, reps_min = v_nowa.reps_min, reps_max = v_nowa.reps_max,
            unit = v_nowa.unit, per_side = v_nowa.per_side, tempo = v_nowa.tempo, rest_min_s = v_nowa.rest_min_s, rest_max_s = v_nowa.rest_max_s, note = v_nowa.note, load_unit = v_nowa.load_unit
          where id = v_poz;
          delete from public.week_targets where session_exercise_id = v_poz;
        end if;
      end if;
      if v_poz is null then
        insert into public.session_exercises (session_id, position, superset_group, exercise_id, sets, reps_min, reps_max, unit, per_side, tempo, rest_min_s, rest_max_s, note, load_unit, replaces_id)
        values (v_sesja, w.nr, v_nowa.superset_group, v_nowa.exercise_id, v_nowa.sets, v_nowa.reps_min, v_nowa.reps_max, v_nowa.unit, v_nowa.per_side, v_nowa.tempo,
                v_nowa.rest_min_s, v_nowa.rest_max_s, v_nowa.note, v_nowa.load_unit, v_nowa.replaces_id)
        returning id into v_poz;
      end if;
      v_pozycje := v_pozycje || v_poz;
      insert into public.week_targets (session_exercise_id, week_no, target_load, target_pct, target_rpe, sets, reps_min, reps_max)
      select v_poz, c.week_no, c.target_load, c.target_pct, c.target_rpe, c.sets, c.reps_min, c.reps_max
      from jsonb_populate_recordset(null::public.week_targets, coalesce(w.d -> 'cele', '[]'::jsonb)) c;
    end loop;

    -- usunięte wiersze: używane zostają dla historii, pozostałe znikają
    update public.session_exercises e set retired_at = now()
    where e.session_id = v_sesja and e.retired_at is null and e.id <> all (v_pozycje)
      and ((v_trwa and e.created_at < v_start_dnia) or exists (select 1 from public.set_logs l where l.session_exercise_id = e.id));
    delete from public.session_exercises e where e.session_id = v_sesja and e.retired_at is null and e.id <> all (v_pozycje);
  end loop;

  -- usunięte sesje: jak wyżej
  update public.program_sessions x set archived_at = now()
  where x.program_id = v_id and x.archived_at is null and x.id <> all (v_sesje)
    and (exists (select 1 from public.workout_logs g where g.program_session_id = x.id)
      or exists (select 1 from public.plan_items i where i.program_session_id = x.id and i.day < (now() at time zone 'Europe/Warsaw')::date));
  delete from public.program_sessions x where x.program_id = v_id and x.archived_at is null and x.id <> all (v_sesje);

  if jsonb_array_length(coalesce(p -> 'plan', '[]'::jsonb)) > 0 then
    -- terminy wskazują sesję numerem na liście, bo nowe sesje nie mają jeszcze identyfikatora
    perform public.zapisz_sesje_programu(v_id, (
      select jsonb_agg(t.value || jsonb_build_object('sesja_id', v_sesje[(t.value ->> 'sesja')::integer + 1]))
      from jsonb_array_elements(p -> 'plan') t
    ));
  end if;
  return v_id;
end $$;

create or replace function public.zapisz_rozgrzewke(p jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := (p ->> 'id')::uuid;
begin
  if v_id is null then
    insert into public.warmup_templates (name, created_by) values (p ->> 'name', auth.uid()) returning id into v_id;
  else
    update public.warmup_templates set name = p ->> 'name' where id = v_id;
    if not found then
      raise exception 'Nie możesz zmienić tej rozgrzewki.';
    end if;
    delete from public.warmup_items where template_id = v_id;
  end if;
  insert into public.warmup_items (template_id, position, exercise_id, quantity, tempo, note)
  select v_id, t.ordinality, (t.value ->> 'exercise_id')::uuid, t.value ->> 'quantity', t.value ->> 'tempo', t.value ->> 'note'
  from jsonb_array_elements(p -> 'pozycje') with ordinality t;
  return v_id;
end $$;

revoke all on function public.zapisz_sesje_programu(uuid, jsonb), public.zapisz_program(jsonb), public.zapisz_rozgrzewke(jsonb) from public, anon;
grant execute on function public.zapisz_sesje_programu(uuid, jsonb), public.zapisz_program(jsonb), public.zapisz_rozgrzewke(jsonb) to authenticated;
