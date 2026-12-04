-- =====================================================================
-- Etap 5: płatności – pakiety i oferta, plan rozliczeń zawodnika, należności,
-- prośby o zmianę pakietu i zamówienia, sekrety Stripe / Fakturowo w Vault
-- =====================================================================

-- ---------- Oferta: pakiety, dodatki, usługi ----------
create table public.offer_items (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('pakiet', 'dodatek', 'usluga')),
  name        text not null check (length(name) between 1 and 120),
  description text check (description is null or length(description) <= 2000),
  price       numeric(10, 2) not null check (price >= 0), -- brutto PLN; pakiet: za miesiąc
  active      boolean not null default true,
  sort        integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- Plan rozliczeń zawodnika (wpisuje trener) ----------
create table public.athlete_billing (
  athlete_id         uuid primary key references public.profiles (id) on delete cascade,
  package_id         uuid references public.offer_items (id) on delete set null,
  monthly_price      numeric(10, 2) check (monthly_price is null or monthly_price >= 0), -- cena indywidualna (pusta = cena pakietu)
  start_month        date check (start_month is null or extract(day from start_month) = 1),
  end_month          date check (end_month is null or extract(day from end_month) = 1),
  auto_pay           boolean not null default false,
  stripe_customer_id text,
  stripe_pm_id       text, -- zapisana metoda do płatności automatycznych
  stripe_pm_label    text, -- np. „Visa •••• 4242”
  invoice            jsonb not null default '{}'::jsonb, -- dane do faktury: firma, nip, ulica, kod, miasto, chce_fakture
  updated_at         timestamptz not null default now()
);

-- ---------- Prośby (zmiana pakietu) i zamówienia (dodatki, usługi) ----------
create table public.orders (
  id          uuid primary key default gen_random_uuid(),
  athlete_id  uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('zmiana_pakietu', 'zamowienie')),
  item_id     uuid references public.offer_items (id) on delete set null,
  item_name   text not null,
  price       numeric(10, 2),
  note        text check (note is null or length(note) <= 1000),
  status      text not null default 'nowe' check (status in ('nowe', 'zaakceptowane', 'odrzucone', 'anulowane')),
  coach_note  text check (coach_note is null or length(coach_note) <= 1000),
  decided_by  uuid references public.profiles (id) on delete set null,
  decided_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index orders_athlete_idx on public.orders (athlete_id, created_at desc);

-- ---------- Należności ----------
create table public.charges (
  id                uuid primary key default gen_random_uuid(),
  athlete_id        uuid not null references public.profiles (id) on delete cascade,
  kind              text not null default 'inna' check (kind in ('abonament', 'zamowienie', 'inna')),
  period_month      date check (period_month is null or extract(day from period_month) = 1), -- abonament: za który miesiąc
  title             text not null check (length(title) between 1 and 160),
  amount            numeric(10, 2) not null check (amount > 0),
  due_date          date not null,
  status            text not null default 'oczekuje' check (status in ('oczekuje', 'oplacona', 'anulowana')),
  paid_at           timestamptz,
  paid_method       text check (paid_method is null or paid_method in ('stripe', 'przelew', 'gotowka', 'inna')),
  paid_note         text check (paid_note is null or length(paid_note) <= 300),
  order_id          uuid references public.orders (id) on delete set null,
  stripe_session_id text,
  stripe_payment_intent text,
  auto_attempted_at timestamptz,
  invoice_number    text, -- numer dokumentu w Fakturowo (api_numer)
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now()
);
create unique index charges_abonament_uniq on public.charges (athlete_id, period_month) where kind = 'abonament' and status <> 'anulowana';
create index charges_athlete_idx on public.charges (athlete_id, due_date desc);
create index charges_status_idx on public.charges (status, due_date);

-- Zaległości: najstarsza nieopłacona należność po terminie
create or replace function public.zaleglosc(p_athlete uuid)
returns table (od date, kwota numeric, liczba bigint)
language sql stable security definer set search_path = '' as $$
  select min(due_date), coalesce(sum(amount), 0), count(*)
  from public.charges
  where athlete_id = p_athlete and status = 'oczekuje' and due_date < (now() at time zone 'Europe/Warsaw')::date
    and (auth.uid() = p_athlete or public.is_head_coach() or auth.role() = 'service_role')
$$;
revoke all on function public.zaleglosc(uuid) from public, anon;
grant execute on function public.zaleglosc(uuid) to authenticated, service_role;

-- ---------- Sekrety integracji w Vault (zapis i odczyt tylko przez serwer) ----------
create or replace function public.ustaw_sekret_aplikacji(p_nazwa text, p_wartosc text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_nazwa not in ('stripe_secret_key', 'stripe_webhook_secret', 'fakturowo_api_id') then
    raise exception 'Nieznany sekret';
  end if;
  select id into v_id from vault.secrets where name = p_nazwa;
  if p_wartosc is null or length(p_wartosc) = 0 then
    if v_id is not null then delete from vault.secrets where id = v_id; end if;
    return;
  end if;
  if v_id is null then
    perform vault.create_secret(p_wartosc, p_nazwa, 'Integracja aplikacji');
  else
    perform vault.update_secret(v_id, p_wartosc);
  end if;
end $$;

create or replace function public.sekret_aplikacji(p_nazwa text)
returns text language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets
  where name = p_nazwa and p_nazwa in ('stripe_secret_key', 'stripe_webhook_secret', 'fakturowo_api_id') limit 1
$$;
revoke all on function public.ustaw_sekret_aplikacji(text, text), public.sekret_aplikacji(text) from public, anon, authenticated;
grant execute on function public.ustaw_sekret_aplikacji(text, text), public.sekret_aplikacji(text) to service_role;

-- ---------- Uprawnienia i RLS ----------
grant select on public.offer_items to authenticated;
grant insert, update, delete on public.offer_items to authenticated;
grant select, insert, update on public.athlete_billing to authenticated;
grant select, insert, update on public.orders to authenticated;
grant select, insert, update, delete on public.charges to authenticated;
grant select, insert, update, delete on public.offer_items, public.athlete_billing, public.orders, public.charges to service_role;

alter table public.offer_items     enable row level security;
alter table public.athlete_billing enable row level security;
alter table public.orders          enable row level security;
alter table public.charges         enable row level security;

-- Oferta: aktywne pozycje widzi każdy zalogowany zawodnik, trener główny wszystko. Trener motoryczny – nic (płatności).
create policy oferta_select on public.offer_items for select to authenticated
  using (public.is_head_coach() or (active and public.my_role() = 'athlete'));
create policy oferta_zapis on public.offer_items for all to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());

-- Plan rozliczeń: zawodnik czyta swój i uzupełnia tylko dane do faktury; trener główny – wszystko
create policy billing_select on public.athlete_billing for select to authenticated
  using (public.is_head_coach() or athlete_id = auth.uid());
create policy billing_trener on public.athlete_billing for all to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());
create policy billing_zawodnik_insert on public.athlete_billing for insert to authenticated
  with check (athlete_id = auth.uid() and package_id is null and monthly_price is null and start_month is null and not auto_pay);
create policy billing_zawodnik_update on public.athlete_billing for update to authenticated
  using (athlete_id = auth.uid()) with check (athlete_id = auth.uid());
-- zawodnik może zmienić wyłącznie dane do faktury – pozostałe kolumny cofa wyzwalacz
create or replace function public.billing_tylko_faktura()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.is_head_coach() or auth.role() = 'service_role' then return new; end if;
  new.package_id := old.package_id; new.monthly_price := old.monthly_price; new.start_month := old.start_month;
  new.end_month := old.end_month; new.auto_pay := old.auto_pay; new.stripe_customer_id := old.stripe_customer_id;
  new.stripe_pm_id := old.stripe_pm_id; new.stripe_pm_label := old.stripe_pm_label;
  return new;
end $$;
create trigger athlete_billing_ochrona before update on public.athlete_billing
  for each row execute function public.billing_tylko_faktura();
revoke all on function public.billing_tylko_faktura() from public, anon, authenticated;

-- Prośby i zamówienia: zawodnik tworzy swoje (status „nowe”) i może je anulować; trener główny decyduje
create policy zamowienia_select on public.orders for select to authenticated
  using (public.is_head_coach() or athlete_id = auth.uid());
create policy zamowienia_insert on public.orders for insert to authenticated
  with check (athlete_id = auth.uid() and status = 'nowe' and decided_by is null);
create policy zamowienia_trener on public.orders for update to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());
create policy zamowienia_anuluj on public.orders for update to authenticated
  using (athlete_id = auth.uid() and status = 'nowe') with check (athlete_id = auth.uid() and status = 'anulowane');

-- Należności: zawodnik czyta swoje; tworzy i zmienia trener główny (płatności Stripe zapisuje serwer)
create policy naleznosci_select on public.charges for select to authenticated
  using (public.is_head_coach() or athlete_id = auth.uid());
create policy naleznosci_trener on public.charges for all to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());

-- Link do PDF faktury z Fakturowo
alter table public.charges add column invoice_url text;
