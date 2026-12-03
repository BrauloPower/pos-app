-- =====================================================================
-- Etap 1 – Fundament
-- Role, profile, zaproszenia, przypisania trenera motorycznego,
-- zgody RODO, ustawienia aplikacji. Dostęp egzekwowany przez RLS.
-- =====================================================================

-- ---------- Typy ----------
create type public.user_role as enum ('head_coach', 'sc_coach', 'athlete');
create type public.consent_type as enum ('terms', 'privacy', 'health_data', 'cycle_phase');

-- ---------- Profile (każdy użytkownik) ----------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  role         public.user_role not null,
  email        text not null,
  first_name   text,
  last_name    text,
  phone        text,
  avatar_path  text,
  onboarded_at timestamptz,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);

-- ---------- Profil zawodnika ----------
create table public.athlete_profiles (
  athlete_id           uuid primary key references public.profiles (id) on delete cascade,
  sports               text[] not null default '{}',
  birth_date           date,
  sex                  text check (sex in ('K', 'M')),
  city                 text,
  goals                text,
  intervals_athlete_id text unique,          -- uzupełnia Etap 2
  updated_at           timestamptz not null default now()
);

-- ---------- Przypisania: trener motoryczny ↔ zawodnik ----------
create table public.sc_assignments (
  sc_coach_id uuid not null references public.profiles (id) on delete cascade,
  athlete_id  uuid not null references public.profiles (id) on delete cascade,
  assigned_by uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (sc_coach_id, athlete_id)
);
create index sc_assignments_athlete_idx on public.sc_assignments (athlete_id);

-- ---------- Zaproszenia ----------
-- Konto w Auth może powstać WYŁĄCZNIE dla e-maila z aktywnym zaproszeniem
-- (trigger poniżej). Rola pochodzi z zaproszenia, nigdy od użytkownika.
create table public.invitations (
  id          uuid primary key default gen_random_uuid(),
  email       text not null check (email = lower(email)),
  role        public.user_role not null,
  athlete_ids uuid[] not null default '{}',  -- dla trenera motorycznego: od razu przypisani zawodnicy
  invited_by  uuid references public.profiles (id) on delete set null,
  status      text not null default 'pending' check (status in ('pending', 'linked', 'revoked')),
  user_id     uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  linked_at   timestamptz
);
create unique index invitations_one_pending_per_email on public.invitations (email) where status = 'pending';

-- ---------- Zgody RODO (dziennik tylko do dopisywania) ----------
create table public.consents (
  id               bigint generated always as identity primary key,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  type             public.consent_type not null,
  granted          boolean not null,
  document_version text not null default '1',
  created_at       timestamptz not null default now()
);
create index consents_user_type_idx on public.consents (user_id, type, created_at desc);

-- Aktualny stan zgód (ostatni wpis dla danego typu)
create view public.current_consents
with (security_invoker = true) as
select distinct on (user_id, type)
  user_id, type, granted, document_version, created_at
from public.consents
order by user_id, type, created_at desc;

-- ---------- Ustawienia aplikacji (jeden wiersz) ----------
create table public.app_settings (
  id         int primary key default 1 check (id = 1),
  company    jsonb not null default '{}',
  modules    jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

insert into public.app_settings (id, company, modules) values (
  1,
  jsonb_build_object(
    'name', 'Power of Science Performance Lab',
    'short_name', 'Performance Lab',
    'app_description', 'Plan, raporty i kontakt z trenerem',
    'logo_url', '/logo.png',
    'legal_name', '', 'nip', '', 'address', '', 'email', '', 'phone', '', 'bank_account', '',
    'terms_url', '', 'privacy_url', ''
  ),
  jsonb_build_object(
    'raporty',          jsonb_build_object('trener', true, 'zawodnik', true),
    'wellness',         jsonb_build_object('trener', true, 'zawodnik', true),
    'krzywa_mocy',      jsonb_build_object('trener', true, 'zawodnik', true),
    'kalendarz_zawodow',jsonb_build_object('trener', true, 'zawodnik', true),
    'badania',          jsonb_build_object('trener', true, 'zawodnik', true),
    'czat',             jsonb_build_object('trener', true, 'zawodnik', true),
    'grupy',            jsonb_build_object('trener', true, 'zawodnik', true),
    'zalecenia_ai',     jsonb_build_object('trener', true, 'zawodnik', false),
    'platnosci',        jsonb_build_object('trener', true, 'zawodnik', true),
    'oferty',           jsonb_build_object('trener', true, 'zawodnik', true)
  )
);

-- ---------- updated_at ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger athlete_profiles_touch before update on public.athlete_profiles
  for each row execute function public.touch_updated_at();
create trigger app_settings_touch before update on public.app_settings
  for each row execute function public.touch_updated_at();

-- =====================================================================
-- Funkcje pomocnicze do RLS (security definer = bez rekurencji polityk)
-- =====================================================================
create or replace function public.my_role()
returns public.user_role language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.is_head_coach()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'head_coach' and is_active)
$$;

create or replace function public.is_sc_coach_of(p_athlete uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.sc_assignments a
    join public.profiles p on p.id = a.sc_coach_id
    where a.sc_coach_id = auth.uid() and a.athlete_id = p_athlete
      and p.role = 'sc_coach' and p.is_active
  )
$$;

revoke all on function public.my_role() from public;
revoke all on function public.is_head_coach() from public;
revoke all on function public.is_sc_coach_of(uuid) from public;
grant execute on function public.my_role() to authenticated;
grant execute on function public.is_head_coach() to authenticated;
grant execute on function public.is_sc_coach_of(uuid) to authenticated;

-- =====================================================================
-- Nowy użytkownik w Auth → profil z rolą z zaproszenia
-- Brak zaproszenia = rejestracja odrzucona (także przez Google/Apple).
-- =====================================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  inv public.invitations%rowtype;
begin
  select * into inv
  from public.invitations
  where email = lower(new.email) and status = 'pending'
  order by created_at desc
  limit 1;

  if not found then
    raise exception 'Rejestracja tylko na zaproszenie trenera (%).', new.email
      using errcode = '42501';
  end if;

  insert into public.profiles (id, role, email)
  values (new.id, inv.role, lower(new.email));

  if inv.role = 'athlete' then
    insert into public.athlete_profiles (athlete_id) values (new.id);
  end if;

  if inv.role = 'sc_coach' and cardinality(inv.athlete_ids) > 0 then
    insert into public.sc_assignments (sc_coach_id, athlete_id, assigned_by)
    select new.id, a, inv.invited_by
    from unnest(inv.athlete_ids) as a
    join public.profiles p on p.id = a and p.role = 'athlete'
    on conflict do nothing;
  end if;

  update public.invitations
     set status = 'linked', user_id = new.id, linked_at = now()
   where id = inv.id;

  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Zmiana e-maila w Auth → aktualizacja profilu
create or replace function public.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = lower(new.email) where id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- =====================================================================
-- Uprawnienia kolumnowe: nikt nie zmieni sobie roli ani statusu
-- =====================================================================
revoke all on public.profiles, public.athlete_profiles, public.sc_assignments,
              public.invitations, public.consents, public.app_settings from anon, authenticated;
revoke all on public.current_consents from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (first_name, last_name, phone, avatar_path, onboarded_at) on public.profiles to authenticated;

grant select on public.athlete_profiles to authenticated;
grant update (sports, birth_date, sex, city, goals) on public.athlete_profiles to authenticated;

grant select, insert, delete on public.sc_assignments to authenticated;
grant select, insert, update on public.invitations to authenticated;

grant select on public.consents to authenticated;
grant insert (user_id, type, granted, document_version) on public.consents to authenticated;
grant select on public.current_consents to authenticated;

grant select on public.app_settings to anon, authenticated;   -- nazwa i logo firmy na ekranie logowania
grant update (company, modules, updated_by) on public.app_settings to authenticated;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.profiles         enable row level security;
alter table public.athlete_profiles enable row level security;
alter table public.sc_assignments   enable row level security;
alter table public.invitations      enable row level security;
alter table public.consents         enable row level security;
alter table public.app_settings     enable row level security;

-- PROFILES
-- Każdy widzi siebie i kadrę trenerską (imiona do czatu i nagłówków).
-- Trener główny widzi wszystkich; trener motoryczny – swoich zawodników.
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid()
  or role in ('head_coach', 'sc_coach')
  or public.is_head_coach()
  or (role = 'athlete' and public.is_sc_coach_of(id))
);
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_update_head on public.profiles for update to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());

-- ATHLETE_PROFILES – tylko sam zawodnik i trener główny
-- (trener motoryczny nie widzi danych osobowych/zdrowotnych z profilu)
create policy athlete_profiles_select on public.athlete_profiles for select to authenticated using (
  athlete_id = auth.uid() or public.is_head_coach()
);
create policy athlete_profiles_update on public.athlete_profiles for update to authenticated
  using (athlete_id = auth.uid() or public.is_head_coach())
  with check (athlete_id = auth.uid() or public.is_head_coach());

-- SC_ASSIGNMENTS – zarządza trener główny; trener motoryczny i zawodnik widzą swoje
create policy sc_assignments_select on public.sc_assignments for select to authenticated using (
  public.is_head_coach() or sc_coach_id = auth.uid() or athlete_id = auth.uid()
);
create policy sc_assignments_insert on public.sc_assignments for insert to authenticated
  with check (public.is_head_coach());
create policy sc_assignments_delete on public.sc_assignments for delete to authenticated
  using (public.is_head_coach());

-- INVITATIONS – tylko trener główny
create policy invitations_head on public.invitations for all to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());

-- CONSENTS – dopisuje tylko właściciel; czyta właściciel i trener główny; brak edycji i usuwania
create policy consents_select on public.consents for select to authenticated using (
  user_id = auth.uid() or public.is_head_coach()
);
create policy consents_insert on public.consents for insert to authenticated
  with check (user_id = auth.uid());

-- APP_SETTINGS – czytają wszyscy, zmienia trener główny
create policy app_settings_select on public.app_settings for select to anon, authenticated using (true);
create policy app_settings_update on public.app_settings for update to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());

-- =====================================================================
-- Storage: logo firmy (publiczne) i awatary (prywatne)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('branding', 'branding', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('avatars', 'avatars', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy branding_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'branding');
create policy branding_write on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and public.is_head_coach());
create policy branding_update on storage.objects for update to authenticated
  using (bucket_id = 'branding' and public.is_head_coach());
create policy branding_delete on storage.objects for delete to authenticated
  using (bucket_id = 'branding' and public.is_head_coach());

-- awatary: plik w folderze <user_id>/...
create policy avatars_read on storage.objects for select to authenticated using (
  bucket_id = 'avatars' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_head_coach()
  )
);
create policy avatars_write on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
