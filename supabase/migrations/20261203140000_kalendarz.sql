-- =====================================================================
-- Etap 3 – Kalendarz: plan w aplikacji, biblioteka, kategorie,
-- notatka tygodniowa, kalendarz zawodów
-- =====================================================================

-- ---------- Kategorie i podtypy treningów (edytowalne) ----------
create table public.workout_categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  parent_id  uuid references public.workout_categories (id) on delete cascade, -- null = kategoria, inaczej podtyp
  sort       integer not null default 100,
  created_at timestamptz not null default now()
);

with kat as (
  insert into public.workout_categories (name, sort) values
    ('Rower', 1), ('Bieg', 2), ('Pływanie', 3), ('Siłownia', 4), ('Regeneracja', 5)
  returning id, name
)
insert into public.workout_categories (name, parent_id, sort)
select p.podtyp, k.id, p.s
from kat k
join (values
  ('Rower', 'Z2', 1), ('Rower', 'Tempo', 2), ('Rower', 'Próg', 3), ('Rower', 'VO2max', 4), ('Rower', 'Interwały', 5), ('Rower', 'Technika', 6),
  ('Bieg', 'Z2', 1), ('Bieg', 'Tempo', 2), ('Bieg', 'Próg', 3), ('Bieg', 'VO2max', 4), ('Bieg', 'Interwały', 5), ('Bieg', 'Technika', 6),
  ('Pływanie', 'Z2', 1), ('Pływanie', 'Próg', 2), ('Pływanie', 'Interwały', 3), ('Pływanie', 'Technika', 4),
  ('Siłownia', 'Siła', 1), ('Siłownia', 'Moc', 2), ('Siłownia', 'Stabilizacja', 3),
  ('Regeneracja', 'Rozjazd', 1), ('Regeneracja', 'Mobilność', 2)
) as p (kategoria, podtyp, s) on p.kategoria = k.name;

-- ---------- Biblioteka treningów ----------
create table public.workout_library (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  sport         text not null default 'Ride',
  category_id   uuid references public.workout_categories (id) on delete set null,
  subtype_id    uuid references public.workout_categories (id) on delete set null,
  description   text,
  steps         jsonb not null default '[]',
  duration_secs integer,
  distance_m    numeric,
  tss_est       numeric,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------- Plan w aplikacji (źródło prawdy) ----------
create table public.plan_items (
  id                 uuid primary key default gen_random_uuid(),
  athlete_id         uuid not null references public.profiles (id) on delete cascade,
  day                date not null,
  sort               integer not null default 0,
  sport              text not null default 'Ride',
  name               text not null,
  description        text,
  steps              jsonb not null default '[]',
  duration_secs      integer,
  distance_m         numeric,
  tss_est            numeric,
  library_id         uuid references public.workout_library (id) on delete set null,
  intervals_event_id text,                 -- id wydarzenia po wysłaniu do intervals.icu
  sent_at            timestamptz,
  sent_hash          text,                 -- skrót treści przy wysyłce: inny = „zmieniony, niewysłany”
  created_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index plan_items_athlete_day_idx on public.plan_items (athlete_id, day);

-- Plan pobrany z intervals.icu: oznaczamy, które wydarzenia pochodzą z aplikacji
alter table public.planned_workouts add column if not exists external_id text;

-- Powiązanie treningu z planem aplikacji
alter table public.activities add column if not exists app_plan_id uuid references public.plan_items (id) on delete set null;

-- ---------- Notatka tygodniowa ----------
create table public.weekly_notes (
  athlete_id        uuid not null references public.profiles (id) on delete cascade,
  week_start        date not null check (extract(isodow from week_start) = 1), -- poniedziałek tygodnia, którego dotyczy
  wellbeing         integer not null check (wellbeing between 1 and 5),
  wellbeing_text    text,
  realization_text  text,
  next_week_tags    text[] not null default '{}',
  next_week_text    text,
  submitted_at      timestamptz not null default now(),
  primary key (athlete_id, week_start)
);

-- ---------- Kalendarz zawodów ----------
create table public.races (
  id                 uuid primary key default gen_random_uuid(),
  athlete_id         uuid not null references public.profiles (id) on delete cascade,
  name               text not null,
  day                date not null,
  sport              text,
  distance           text,
  priority           text check (priority in ('A', 'B', 'C')),
  proposed_priority  text check (proposed_priority in ('A', 'B', 'C')),
  goal               text,
  created_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index races_athlete_day_idx on public.races (athlete_id, day);

create trigger workout_library_touch before update on public.workout_library for each row execute function public.touch_updated_at();
create trigger plan_items_touch before update on public.plan_items for each row execute function public.touch_updated_at();
create trigger races_touch before update on public.races for each row execute function public.touch_updated_at();

-- Priorytet A/B/C ustala tylko trener główny; zawodnik może go zaproponować.
create or replace function public.races_priorytet()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_head_coach() and auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.priority := null;
    else
      new.priority := old.priority;
    end if;
  end if;
  return new;
end $$;
create trigger races_priorytet before insert or update on public.races for each row execute function public.races_priorytet();

-- ---------- Nowe reguły alertów ----------
insert into public.alert_rules (key, name, threshold, unit, description, for_sc, sort) values
  ('weekly_note_missing', 'Brak notatki tygodniowej', null, null, 'Zawodnik nie wypełnił notatki za miniony tydzień', false, 110),
  ('race_added',          'Nowe zawody w kalendarzu', null, null, 'Zawodnik dodał zawody do kalendarza', true, 120)
on conflict (key) do nothing;

-- Zawodnik dodał zawody → alert dla trenera
create or replace function public.races_alert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  w_regula boolean;
begin
  if new.created_by = new.athlete_id then
    select enabled into w_regula from public.alert_rules where key = 'race_added';
    if coalesce(w_regula, false) then
      insert into public.alerts (athlete_id, rule_key, day, title, detail, severity, dedupe_key)
      values (new.athlete_id, 'race_added', current_date, 'Nowe zawody w kalendarzu',
              new.name || ' · ' || to_char(new.day, 'DD.MM.YYYY') ||
                coalesce(' · proponowany priorytet ' || new.proposed_priority, ''),
              'info', 'race:' || new.id)
      on conflict (dedupe_key) do nothing;
    end if;
  end if;
  return new;
end $$;
create trigger races_alert after insert on public.races for each row execute function public.races_alert();

revoke all on function public.races_priorytet() from public, anon, authenticated;
revoke all on function public.races_alert() from public, anon, authenticated;

-- =====================================================================
-- Uprawnienia i RLS
-- =====================================================================
revoke all on public.workout_categories, public.workout_library, public.plan_items, public.weekly_notes, public.races
  from anon, authenticated;

grant select, insert, update, delete on public.workout_categories, public.workout_library, public.plan_items to authenticated;
grant select, insert, update on public.weekly_notes to authenticated;
grant select, insert, update, delete on public.races to authenticated;
grant select, insert, update, delete on public.workout_categories, public.workout_library, public.plan_items,
  public.weekly_notes, public.races to service_role;

alter table public.workout_categories enable row level security;
alter table public.workout_library    enable row level security;
alter table public.plan_items         enable row level security;
alter table public.weekly_notes       enable row level security;
alter table public.races              enable row level security;

-- Kategorie i biblioteka: kadra trenerska czyta, trener główny zmienia
create policy kategorie_select on public.workout_categories for select to authenticated
  using (public.my_role() in ('head_coach', 'sc_coach'));
create policy kategorie_zapis on public.workout_categories for all to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());
create policy biblioteka_select on public.workout_library for select to authenticated
  using (public.my_role() in ('head_coach', 'sc_coach'));
create policy biblioteka_zapis on public.workout_library for all to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());

-- Plan: zawodnik swój (tylko odczyt), trener główny wszystko.
-- Trener motoryczny widzi tylko obciążenie zaplanowane (load_by_day).
create policy plan_select on public.plan_items for select to authenticated
  using (athlete_id = auth.uid() or public.is_head_coach());
create policy plan_zapis on public.plan_items for all to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());

-- Notatka: zawodnik wypełnia swoją, trener główny czyta wszystkie
create policy notatki_select on public.weekly_notes for select to authenticated
  using (athlete_id = auth.uid() or public.is_head_coach());
create policy notatki_insert on public.weekly_notes for insert to authenticated
  with check (athlete_id = auth.uid());
create policy notatki_update on public.weekly_notes for update to authenticated
  using (athlete_id = auth.uid()) with check (athlete_id = auth.uid());

-- Zawody: zawodnik swoje, trener główny wszystkie, trener motoryczny swoich zawodników (odczyt)
create policy zawody_select on public.races for select to authenticated
  using (athlete_id = auth.uid() or public.is_head_coach() or public.is_sc_coach_of(athlete_id));
create policy zawody_insert on public.races for insert to authenticated
  with check ((athlete_id = auth.uid() or public.is_head_coach()) and created_by = auth.uid());
create policy zawody_update on public.races for update to authenticated
  using (athlete_id = auth.uid() or public.is_head_coach())
  with check (athlete_id = auth.uid() or public.is_head_coach());
create policy zawody_delete on public.races for delete to authenticated
  using (athlete_id = auth.uid() or public.is_head_coach());

-- =====================================================================
-- Obciążenie: plan z aplikacji + plan z intervals.icu, który nie pochodzi z aplikacji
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
  plan_wszystko as (
    select i.athlete_id, i.day, coalesce(w.training_load, i.tss_est) l, coalesce(w.moving_time, i.duration_secs) s
    from public.plan_items i
    left join public.planned_workouts w on w.id = i.intervals_event_id
    where i.day between p_from and p_to
    union all
    select w.athlete_id, w.day, w.training_load, w.moving_time
    from public.planned_workouts w
    where w.day between p_from and p_to
      and w.external_id is null
      and not exists (select 1 from public.plan_items i where i.intervals_event_id = w.id)
  ),
  plan as (
    select pw.athlete_id, pw.day, sum(pw.l) l, sum(pw.s) s, count(*) n
    from plan_wszystko pw join dostep d on d.id = pw.athlete_id
    group by 1, 2
  )
  select coalesce(wyk.athlete_id, plan.athlete_id), coalesce(wyk.day, plan.day),
         wyk.l, wyk.s::bigint, plan.l, plan.s::bigint, coalesce(wyk.n, 0)::int, coalesce(plan.n, 0)::int
  from wyk full join plan on plan.athlete_id = wyk.athlete_id and plan.day = wyk.day
$$;
revoke all on function public.load_by_day(date, date) from public, anon;
grant execute on function public.load_by_day(date, date) to authenticated;
