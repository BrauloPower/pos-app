-- =====================================================================
-- Saldo zawodnika: wpłaty jako osobne wpisy. Wpłata rozlicza opłaty od
-- najstarszej (także częściowo), a nadwyżka zostaje na kolejne opłaty.
-- =====================================================================

-- ---------- Wpłaty i ich rozliczenie ----------
create table public.payments (
  id                    uuid primary key default gen_random_uuid(),
  athlete_id            uuid not null references public.profiles (id) on delete cascade,
  amount                numeric(10, 2) not null check (amount > 0),
  method                text not null check (method in ('gotowka', 'blik', 'przelew', 'inna', 'stripe')),
  day                   date not null,
  note                  text check (note is null or length(note) <= 300),
  stripe_payment_intent text,
  stripe_session_id     text,
  created_by            uuid references public.profiles (id) on delete set null,
  created_at            timestamptz not null default now(),
  cancelled_at          timestamptz, -- cofnięta pomyłka
  cancelled_by          uuid references public.profiles (id) on delete set null
);
create index payments_athlete_idx on public.payments (athlete_id, day desc);
create index payments_day_idx on public.payments (day desc);
create unique index payments_stripe_uniq on public.payments (stripe_payment_intent) where stripe_payment_intent is not null;

create table public.payment_allocations (
  payment_id uuid not null references public.payments (id) on delete cascade,
  charge_id  uuid not null references public.charges (id) on delete cascade,
  amount     numeric(10, 2) not null check (amount > 0),
  primary key (payment_id, charge_id)
);
create index payment_allocations_charge_idx on public.payment_allocations (charge_id);

-- Ile z opłaty jest już pokryte wpłatami
alter table public.charges
  add column covered numeric(10, 2) not null default 0,
  add constraint charges_covered_check check (covered >= 0 and covered <= amount);
alter table public.charges drop constraint charges_paid_method_check;
alter table public.charges add constraint charges_paid_method_check
  check (paid_method is null or paid_method in ('stripe', 'przelew', 'gotowka', 'blik', 'inna'));

-- Odczyt: tylko trener główny. Zapis wyłącznie przez funkcje poniżej.
revoke all on public.payments, public.payment_allocations from anon, authenticated;
grant select on public.payments, public.payment_allocations to authenticated, service_role;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
create policy wplaty_trener on public.payments for select to authenticated using (public.is_head_coach());
create policy rozliczenia_trener on public.payment_allocations for select to authenticated using (public.is_head_coach());

-- ---------- Rozliczanie ----------
-- Wolne środki z wpłat pokrywają nieopłacone należności: najpierw wskazane, potem od najstarszego terminu.
create or replace function public.rozlicz_saldo(p_athlete uuid, p_najpierw uuid[] default '{}')
returns void language plpgsql security definer set search_path = '' as $$
declare
  n record;
  w record;
  v_brak numeric;
  v_kwota numeric;
begin
  perform pg_advisory_xact_lock(hashtextextended('saldo:' || p_athlete::text, 0));
  for n in
    select c.id, c.amount - c.covered as brak from public.charges c
    where c.athlete_id = p_athlete and c.status = 'oczekuje'
    order by (c.id = any (coalesce(p_najpierw, '{}'))) desc, c.due_date, c.created_at, c.id
  loop
    v_brak := n.brak;
    for w in
      select p.id, p.method, p.day,
             p.amount - coalesce((select sum(a.amount) from public.payment_allocations a where a.payment_id = p.id), 0) as wolne
      from public.payments p
      where p.athlete_id = p_athlete and p.cancelled_at is null
      order by p.day, p.created_at, p.id
    loop
      exit when v_brak <= 0;
      continue when w.wolne <= 0;
      v_kwota := least(v_brak, w.wolne);
      v_brak := v_brak - v_kwota;
      insert into public.payment_allocations as r (payment_id, charge_id, amount) values (w.id, n.id, v_kwota)
        on conflict (payment_id, charge_id) do update set amount = r.amount + excluded.amount;
      update public.charges c set
        covered = c.covered + v_kwota,
        status = case when v_brak = 0 then 'oplacona' else c.status end,
        paid_at = case when v_brak = 0 then (w.day + time '12:00') at time zone 'Europe/Warsaw' else c.paid_at end,
        paid_method = case when v_brak = 0 then w.method else c.paid_method end
      where c.id = n.id;
    end loop;
    exit when v_brak > 0; -- brak wolnych środków
  end loop;
end $$;
revoke all on function public.rozlicz_saldo(uuid, uuid[]) from public, anon, authenticated;

-- Nowa opłata od razu korzysta z nadpłaty, a anulowana oddaje pokrytą kwotę na saldo
create or replace function public.naleznosc_saldo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    delete from public.payment_allocations where charge_id = new.id;
    update public.charges set covered = 0, paid_at = null, paid_method = null where id = new.id;
  end if;
  perform public.rozlicz_saldo(new.athlete_id);
  return null;
end $$;
revoke all on function public.naleznosc_saldo() from public, anon, authenticated;
create trigger naleznosc_nowa after insert on public.charges
  for each row when (new.status = 'oczekuje') execute function public.naleznosc_saldo();
create trigger naleznosc_anulowana after update of status on public.charges
  for each row when (new.status = 'anulowana' and old.status <> 'anulowana') execute function public.naleznosc_saldo();

-- Zapis wpłaty. Zwraca null, gdy ta sama płatność online jest już zapisana.
create or replace function public.zapisz_wplate(
  p_athlete uuid, p_amount numeric, p_method text, p_day date default null, p_note text default null,
  p_najpierw uuid[] default '{}', p_intent text default null, p_sesja text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_serwer boolean := coalesce(auth.role(), '') = 'service_role';
  v_dzis date := (now() at time zone 'Europe/Warsaw')::date;
  v_id uuid;
begin
  if not (v_serwer or public.is_head_coach()) then raise exception 'Brak uprawnień do zapisu wpłat.'; end if;
  if p_method = 'stripe' and not v_serwer then raise exception 'Płatności online zapisują się same.'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_athlete and p.role = 'athlete') then
    raise exception 'Wybierz zawodnika.';
  end if;
  if p_amount is null or round(p_amount, 2) <= 0 or p_amount > 100000 then raise exception 'Podaj kwotę od 0,01 do 100 000 zł.'; end if;
  if coalesce(p_day, v_dzis) > v_dzis then raise exception 'Data wpłaty nie może być z przyszłości.'; end if;
  insert into public.payments (athlete_id, amount, method, day, note, stripe_payment_intent, stripe_session_id, created_by)
  values (p_athlete, round(p_amount, 2), p_method, coalesce(p_day, v_dzis), nullif(left(trim(coalesce(p_note, '')), 300), ''), p_intent, p_sesja, auth.uid())
  on conflict (stripe_payment_intent) where stripe_payment_intent is not null do nothing
  returning id into v_id;
  if v_id is not null then perform public.rozlicz_saldo(p_athlete, p_najpierw); end if;
  return v_id;
end $$;

-- Cofnięcie pomyłki: opłaty wracają do nieopłaconych, a pozostałe wpłaty rozliczają się od nowa
create or replace function public.cofnij_wplate(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v public.payments;
  v_od date;
begin
  if not public.is_head_coach() then raise exception 'Brak uprawnień.'; end if;
  select * into v from public.payments where id = p_id;
  if v.id is null then return false; end if;
  if v.method = 'stripe' then raise exception 'Płatność online cofasz zwrotem w panelu Stripe.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('saldo:' || v.athlete_id::text, 0));
  update public.payments set cancelled_at = now(), cancelled_by = auth.uid() where id = p_id and cancelled_at is null;
  if not found then return false; end if;
  -- Razem z tą wpłatą uwalniamy wpłaty ręczne z późniejszych opłat, żeby znów pokryły najpierw najstarszą
  select min(c.due_date) into v_od from public.payment_allocations a join public.charges c on c.id = a.charge_id where a.payment_id = p_id;
  with zdjete as (
    delete from public.payment_allocations a using public.charges c, public.payments p
    where c.id = a.charge_id and p.id = a.payment_id and p.athlete_id = v.athlete_id
      and (p.id = p_id or (p.method <> 'stripe' and c.due_date > v_od))
    returning a.charge_id, a.amount
  )
  update public.charges c set covered = c.covered - x.suma, status = 'oczekuje', paid_at = null, paid_method = null
  from (select charge_id, sum(amount) as suma from zdjete group by charge_id) x where x.charge_id = c.id;
  perform public.rozlicz_saldo(v.athlete_id);
  return true;
end $$;

-- Salda: trener główny widzi wszystkie, zawodnik tylko swoje
create or replace function public.salda()
returns table (athlete_id uuid, nadplata numeric, do_zaplaty numeric, zalegle numeric)
language sql stable security definer set search_path = '' as $$
  select p.id,
    coalesce((select sum(w.amount) from public.payments w where w.athlete_id = p.id and w.cancelled_at is null), 0)
      - coalesce((select sum(a.amount) from public.payment_allocations a join public.payments w on w.id = a.payment_id
                  where w.athlete_id = p.id and w.cancelled_at is null), 0),
    coalesce((select sum(c.amount - c.covered) from public.charges c where c.athlete_id = p.id and c.status = 'oczekuje'), 0),
    coalesce((select sum(c.amount - c.covered) from public.charges c where c.athlete_id = p.id and c.status = 'oczekuje'
              and c.due_date < (now() at time zone 'Europe/Warsaw')::date), 0)
  from public.profiles p
  where p.role = 'athlete' and (p.id = auth.uid() or public.is_head_coach())
$$;

-- Zaległość liczy to, co faktycznie zostało do zapłaty
create or replace function public.zaleglosc(p_athlete uuid)
returns table (od date, kwota numeric, liczba bigint)
language sql stable security definer set search_path = '' as $$
  select min(due_date), coalesce(sum(amount - covered), 0), count(*)
  from public.charges
  where athlete_id = p_athlete and status = 'oczekuje' and due_date < (now() at time zone 'Europe/Warsaw')::date
    and (auth.uid() = p_athlete or public.is_head_coach() or auth.role() = 'service_role')
$$;

revoke all on function public.zapisz_wplate(uuid, numeric, text, date, text, uuid[], text, text), public.cofnij_wplate(uuid), public.salda() from public, anon;
grant execute on function public.zapisz_wplate(uuid, numeric, text, date, text, uuid[], text, text) to authenticated, service_role;
grant execute on function public.cofnij_wplate(uuid), public.salda() to authenticated;
