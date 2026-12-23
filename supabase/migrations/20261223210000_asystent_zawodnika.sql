-- Asystent zawodnika: osobne rozmowy, udostępnianie wybranych wpisów z notatnika i nowa treść zgody (wersja 3).

-- Notatnik trenera zostaje prywatny. Asystent dostaje tylko wpisy, które trener sam udostępni.
alter table public.ai_memory add column if not exists dla_zawodnika boolean not null default false;

create table public.asystent_wiadomosci (
  id          bigint generated always as identity primary key,
  session_id  uuid not null,
  athlete_id  uuid not null references public.profiles (id) on delete cascade,
  role        text not null check (role in ('user', 'assistant')),
  content     text not null check (length(content) <= 30000),
  extra       jsonb not null default '{}',   -- szkice wiadomości do trenera
  usage       jsonb,                          -- zużycie tokenów i model
  created_at  timestamptz not null default now()
);
create index asystent_wiadomosci_athlete_idx on public.asystent_wiadomosci (athlete_id, id desc);
create index asystent_wiadomosci_session_idx on public.asystent_wiadomosci (session_id, id);

-- Zapisuje wyłącznie serwer, żeby nikt nie podrobił odpowiedzi asystenta ani nie obszedł dziennego limitu.
revoke all on public.asystent_wiadomosci from anon, authenticated;
grant select, delete on public.asystent_wiadomosci to authenticated;
grant select, insert, update, delete on public.asystent_wiadomosci to service_role;
alter table public.asystent_wiadomosci enable row level security;
create policy asystent_select on public.asystent_wiadomosci for select to authenticated
  using (athlete_id = (select auth.uid()) or (select public.is_head_coach()));
create policy asystent_delete on public.asystent_wiadomosci for delete to authenticated
  using ((select public.is_head_coach()));

create or replace function public.ma_zgode_ai(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (public.is_head_coach() or p_user = (select auth.uid()))
    and coalesce((select granted from public.current_consents where user_id = p_user and type::text = 'health_data'), false)
    and coalesce((select granted and document_version = '3' from public.current_consents where user_id = p_user and type::text = 'ai'), false)
$$;
