-- Ocena treningu przez zawodnika: samopoczucie, zmęczenie (1–10) i krótki komentarz.
create table public.activity_feedback (
  activity_id text primary key references public.activities (id) on delete cascade,
  athlete_id  uuid not null references public.profiles (id) on delete cascade,
  feel        integer check (feel between 1 and 10),     -- samopoczucie na treningu, 10 = najlepsze
  fatigue     integer check (fatigue between 1 and 10),  -- zmęczenie po treningu, 10 = największe
  comment     text check (comment is null or length(comment) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index activity_feedback_athlete_idx on public.activity_feedback (athlete_id);
create trigger activity_feedback_touch before update on public.activity_feedback
  for each row execute function public.touch_updated_at();

revoke all on public.activity_feedback from anon, authenticated;
grant select, insert, update on public.activity_feedback to authenticated;
grant select, insert, update, delete on public.activity_feedback to service_role;
alter table public.activity_feedback enable row level security;

-- Dane o zdrowiu: czyta zawodnik (swoje) i trener główny; pisze tylko zawodnik, do własnych treningów i za zgodą.
-- Trener motoryczny nie ma dostępu.
create policy ocena_select on public.activity_feedback for select to authenticated
  using (athlete_id = (select auth.uid()) or public.is_head_coach());
create policy ocena_insert on public.activity_feedback for insert to authenticated
  with check (
    athlete_id = (select auth.uid())
    and public.ma_zgode_zdrowie((select auth.uid()))
    and exists (select 1 from public.activities a where a.id = activity_id and a.athlete_id = (select auth.uid()))
  );
create policy ocena_update on public.activity_feedback for update to authenticated
  using (athlete_id = (select auth.uid()))
  with check (
    athlete_id = (select auth.uid())
    and public.ma_zgode_zdrowie((select auth.uid()))
    and exists (select 1 from public.activities a where a.id = activity_id and a.athlete_id = (select auth.uid()))
  );

-- Próg okienka po treningu – edytowalny w Ustawieniach trenera razem z progami alertów.
insert into public.alert_rules (key, name, threshold, unit, description, for_sc, sort) values
  ('feedback_prompt', 'Okienko po treningu', 100, 'TSS – powyżej', 'To nie alert: po takim treningu zawodnik widzi w aplikacji okienko z samopoczuciem, zmęczeniem i komentarzem.', false, 130)
on conflict (key) do nothing;
