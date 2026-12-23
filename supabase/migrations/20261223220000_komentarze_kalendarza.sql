-- Komentarze trenera do dnia w kalendarzu. Zawodnik widzi tylko te oznaczone jako widoczne, trener motoryczny żadnych.
create table public.plan_comments (
  id          uuid primary key default gen_random_uuid(),
  athlete_id  uuid not null references public.profiles (id) on delete cascade,
  day         date not null,
  content     text not null check (length(content) between 1 and 2000),
  visible     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index plan_comments_athlete_day_idx on public.plan_comments (athlete_id, day);

revoke all on public.plan_comments from anon, authenticated;
grant select, insert, update, delete on public.plan_comments to authenticated, service_role;
alter table public.plan_comments enable row level security;
create policy plan_comments_select on public.plan_comments for select to authenticated
  using ((visible and athlete_id = (select auth.uid())) or (select public.is_head_coach()));
create policy plan_comments_insert on public.plan_comments for insert to authenticated with check ((select public.is_head_coach()));
create policy plan_comments_update on public.plan_comments for update to authenticated
  using ((select public.is_head_coach())) with check ((select public.is_head_coach()));
create policy plan_comments_delete on public.plan_comments for delete to authenticated using ((select public.is_head_coach()));
