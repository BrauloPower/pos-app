-- =====================================================================
-- Trener motoryczny: własne treningi, obciążenie bez szczegółów,
-- rodzaje pakietów i treningi 1/1 do zapłaty.
-- Nie widzi: treningów trenera głównego, biblioteki, komentarzy, kwot i zaległości.
-- =====================================================================

-- ---------- Treningi motoryczne w planie ----------
alter table public.plan_items
  add column if not exists motor boolean not null default false,      -- zaplanowany przez trenera motorycznego
  add column if not exists exercises jsonb not null default '[]';     -- lista ćwiczeń (siłownia, mobilność)
alter table public.workout_library
  add column if not exists exercises jsonb not null default '[]';

-- Biblioteka i kategorie: tylko trener główny
alter policy kategorie_select on public.workout_categories using (public.is_head_coach());
alter policy biblioteka_select on public.workout_library using (public.is_head_coach());

-- Trener motoryczny: wyłącznie treningi motoryczne przypisanych zawodników
create policy plan_motor_select on public.plan_items for select to authenticated
  using (motor and public.is_sc_coach_of(athlete_id));
create policy plan_motor_insert on public.plan_items for insert to authenticated
  with check (motor and created_by = auth.uid() and public.is_sc_coach_of(athlete_id));
create policy plan_motor_update on public.plan_items for update to authenticated
  using (motor and public.is_sc_coach_of(athlete_id)) with check (motor and public.is_sc_coach_of(athlete_id));
create policy plan_motor_delete on public.plan_items for delete to authenticated
  using (motor and public.is_sc_coach_of(athlete_id));

-- Pola wysyłki do intervals.icu, zawodnika i autora trener motoryczny nie zmienia (zapisuje je serwer).
create or replace function public.plan_motor_ochrona()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'sc_coach' then return new; end if;
  new.motor := true;
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.library_id := null;
    new.intervals_event_id := null;
    new.sent_at := null;
    new.sent_hash := null;
  else
    new.athlete_id := old.athlete_id;
    new.created_by := old.created_by;
    new.library_id := old.library_id;
    new.intervals_event_id := old.intervals_event_id;
    new.sent_at := old.sent_at;
    new.sent_hash := old.sent_hash;
  end if;
  return new;
end $$;
revoke all on function public.plan_motor_ochrona() from public, anon, authenticated;
create trigger plan_items_motor_ochrona before insert or update on public.plan_items
  for each row execute function public.plan_motor_ochrona();

-- Czy trening motoryczny został zrobiony (czas i TSS, bez raportu i komentarza)
create or replace function public.sc_wykonanie(p_from date, p_to date)
returns table (plan_id uuid, secs bigint, load numeric)
language sql stable security definer set search_path = '' as $$
  select i.id, sum(a.moving_time)::bigint, sum(a.training_load)::numeric
  from public.plan_items i join public.activities a on a.app_plan_id = i.id
  where i.motor and i.day between p_from and p_to
    and (public.is_head_coach() or public.is_sc_coach_of(i.athlete_id))
  group by i.id
$$;

-- CTL i ATL dzień po dniu (bez pozostałych danych wellness) oraz liczba treningów bez TSS
create or replace function public.sc_forma(p_from date, p_to date)
returns table (athlete_id uuid, day date, ctl numeric, atl numeric, bez_tss integer)
language sql stable security definer set search_path = '' as $$
  with dostep as (
    select p.id from public.profiles p
    where p.role = 'athlete' and (public.is_head_coach() or public.is_sc_coach_of(p.id))
  ),
  f as (
    select w.athlete_id, w.day, w.ctl::numeric as ctl, w.atl::numeric as atl
    from public.wellness w join dostep d on d.id = w.athlete_id
    where w.day between p_from and p_to and (w.ctl is not null or w.atl is not null)
  ),
  b as (
    select a.athlete_id, a.day, count(*)::int as n
    from public.activities a join dostep d on d.id = a.athlete_id
    where a.day between p_from and p_to and a.training_load is null
    group by 1, 2
  )
  select coalesce(f.athlete_id, b.athlete_id), coalesce(f.day, b.day), f.ctl, f.atl, coalesce(b.n, 0)
  from f full join b on b.athlete_id = f.athlete_id and b.day = f.day
$$;

-- Alerty ze szczegółami treningów (interwały, plan vs wykonanie, RPE) nie są dla trenera motorycznego
update public.alert_rules set for_sc = false
where key in ('interval_realization', 'plan_deviation', 'workout_metric_dev', 'rpe');

-- ---------- Rodzaje pakietów (nazwy edytowalne) ----------
create table public.package_types (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  sort       integer not null default 100,
  created_at timestamptz not null default now()
);
insert into public.package_types (name, sort) values
  ('Plan miesięczny + 1 trening w miesiącu', 10),
  ('Plan miesięczny', 20),
  ('Treningi grupowe', 30),
  ('Treningi indywidualne', 40);
grant select, insert, update, delete on public.package_types to authenticated, service_role;
alter table public.package_types enable row level security;
create policy rodzaje_pakietow on public.package_types for all to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());

alter table public.offer_items
  add column if not exists package_type_id uuid references public.package_types (id) on delete set null,
  add column if not exists trening_1na1 boolean not null default false; -- pozycja, którą dolicza trener motoryczny

-- Rodzaje pakietów przypisanych zawodników w bieżącym miesiącu: bez kwot, nazw z oferty i zaległości
create or replace function public.sc_pakiety()
returns table (athlete_id uuid, rodzaj text)
language sql stable security definer set search_path = '' as $$
  select distinct s.athlete_id, t.name
  from public.athlete_subscriptions s
  join public.offer_items o on o.id = s.item_id
  left join public.package_types t on t.id = o.package_type_id
  where (public.is_head_coach() or public.is_sc_coach_of(s.athlete_id))
    and s.start_month <= date_trunc('month', now() at time zone 'Europe/Warsaw')::date
    and (s.end_month is null or s.end_month >= date_trunc('month', now() at time zone 'Europe/Warsaw')::date)
$$;

-- ---------- Treningi 1/1 do zapłaty ----------
alter table public.charges add column if not exists training_day date; -- dzień treningu 1/1
create unique index charges_1na1_uniq on public.charges (athlete_id, created_by, training_day)
  where training_day is not null and status <> 'anulowana';

-- Pozycje cennika do wyboru – sama nazwa
create or replace function public.sc_uslugi_1na1()
returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select o.id, o.name from public.offer_items o
  where o.trening_1na1 and o.price > 0 and public.my_role() in ('sc_coach', 'head_coach')
  order by o.sort, o.name
$$;

-- Dodaje należność po cenie z cennika trenera głównego
create or replace function public.dodaj_trening_1na1(p_athlete uuid, p_item uuid, p_day date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_poz public.offer_items;
  v_dzis date := (now() at time zone 'Europe/Warsaw')::date;
  v_dni integer;
  v_id uuid;
begin
  if not public.is_sc_coach_of(p_athlete) then
    raise exception 'Ten zawodnik nie jest do Ciebie przypisany.';
  end if;
  if p_day is null or p_day < v_dzis - 60 or p_day > v_dzis + 60 then
    raise exception 'Wybierz dzień z ostatnich lub najbliższych 60 dni.';
  end if;
  select * into v_poz from public.offer_items where id = p_item and trening_1na1 and price > 0;
  if v_poz.id is null then
    raise exception 'Trener główny nie ustawił ceny tego treningu.';
  end if;
  select coalesce((company -> 'platnosci' ->> 'dni_na_zaplate_1na1')::integer, 7) into v_dni from public.app_settings limit 1;
  insert into public.charges (athlete_id, kind, title, amount, due_date, created_by, training_day)
  values (p_athlete, 'zamowienie', left(v_poz.name, 140) || ' – ' || to_char(p_day, 'DD.MM.YYYY'), v_poz.price,
          greatest(p_day, v_dzis) + coalesce(v_dni, 7), auth.uid(), p_day)
  returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception 'Trening 1/1 z tego dnia jest już dodany.';
end $$;

-- Wycofanie pomyłki: tylko własny, jeszcze nieopłacony trening
create or replace function public.wycofaj_trening_1na1(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.charges set status = 'anulowana'
  where id = p_id and created_by = auth.uid() and training_day is not null and status = 'oczekuje'
    and public.is_sc_coach_of(athlete_id);
  return found;
end $$;

-- Lista własnych treningów 1/1: bez kwoty i bez informacji, czy opłacone
create or replace function public.moje_treningi_1na1()
returns table (id uuid, athlete_id uuid, training_day date, title text, wycofany boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.athlete_id, c.training_day, c.title, c.status = 'anulowana'
  from public.charges c
  where c.created_by = auth.uid() and c.training_day is not null and public.is_sc_coach_of(c.athlete_id)
  order by c.training_day desc, c.created_at desc
  limit 200
$$;

revoke all on function public.sc_wykonanie(date, date), public.sc_forma(date, date), public.sc_pakiety(), public.sc_uslugi_1na1(),
  public.dodaj_trening_1na1(uuid, uuid, date), public.wycofaj_trening_1na1(uuid), public.moje_treningi_1na1() from public, anon;
grant execute on function public.sc_wykonanie(date, date), public.sc_forma(date, date), public.sc_pakiety(), public.sc_uslugi_1na1(),
  public.dodaj_trening_1na1(uuid, uuid, date), public.wycofaj_trening_1na1(uuid), public.moje_treningi_1na1() to authenticated;
