-- Zawodnik może mieć kilka pakietów naraz (każdy z własną ceną i zakresem miesięcy).
-- athlete_billing zostaje dla danych do faktury i Stripe; package_id/start_month/end_month – nieużywane.
create table public.athlete_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  athlete_id    uuid not null references public.profiles (id) on delete cascade,
  item_id       uuid not null references public.offer_items (id) on delete restrict,
  monthly_price numeric(10, 2) check (monthly_price is null or monthly_price >= 0),
  start_month   date not null check (extract(day from start_month) = 1),
  end_month     date check (end_month is null or extract(day from end_month) = 1),
  note          text check (note is null or length(note) <= 300),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (end_month is null or end_month >= start_month)
);
create index athlete_subscriptions_athlete_idx on public.athlete_subscriptions (athlete_id);

insert into public.athlete_subscriptions (athlete_id, item_id, monthly_price, start_month, end_month)
select athlete_id, package_id, monthly_price, start_month, end_month from public.athlete_billing
where package_id is not null and start_month is not null;

alter table public.charges add column subscription_id uuid references public.athlete_subscriptions (id) on delete set null;
update public.charges c set subscription_id = s.id from public.athlete_subscriptions s
where c.kind = 'abonament' and c.athlete_id = s.athlete_id and c.subscription_id is null;
drop index if exists public.charges_abonament_uniq;
create unique index charges_subskrypcja_uniq on public.charges (subscription_id, period_month) where kind = 'abonament' and status <> 'anulowana';

grant select, insert, update, delete on public.athlete_subscriptions to authenticated, service_role;
alter table public.athlete_subscriptions enable row level security;
create policy subskrypcje_select on public.athlete_subscriptions for select to authenticated
  using (public.is_head_coach() or athlete_id = auth.uid());
create policy subskrypcje_trener on public.athlete_subscriptions for all to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());
