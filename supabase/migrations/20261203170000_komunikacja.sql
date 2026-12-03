-- =====================================================================
-- Etap 4: czat (1:1 i grupy), komunikaty, pliki i badania, powiadomienia push
-- Grupa = kanał od trenera: wiadomości trenera widzą wszyscy członkowie,
-- odpowiedź zawodnika trafia do prywatnego wątku (zawodnik + trenerzy grupy).
-- =====================================================================

-- ---------- Grupy ----------
create table public.chat_groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(name) between 1 and 60),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.chat_group_members (
  group_id uuid not null references public.chat_groups (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  is_coach boolean not null default false, -- prowadzący (np. trener motoryczny w grupie Siłownia)
  added_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index chat_group_members_user_idx on public.chat_group_members (user_id);

-- ---------- Rozmowy ----------
create table public.conversations (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('direct', 'group')),
  group_id   uuid unique references public.chat_groups (id) on delete cascade,
  user_a     uuid references public.profiles (id) on delete cascade,
  user_b     uuid references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (
    (kind = 'group' and group_id is not null and user_a is null and user_b is null)
    or (kind = 'direct' and group_id is null and user_a is not null and user_b is not null and user_a < user_b)
  )
);
create unique index conversations_direct_uniq on public.conversations (user_a, user_b) where kind = 'direct';

create table public.messages (
  id                bigint generated always as identity primary key,
  conversation_id   uuid not null references public.conversations (id) on delete cascade,
  sender_id         uuid not null references public.profiles (id) on delete cascade,
  thread_athlete_id uuid references public.profiles (id) on delete cascade, -- tylko w grupie: prywatny wątek zawodnika
  body              text check (body is null or length(body) <= 4000),
  attachment_path   text,
  attachment_name   text,
  attachment_mime   text,
  attachment_size   integer,
  created_at        timestamptz not null default now(),
  check (body is not null or attachment_path is not null)
);
create index messages_conv_idx on public.messages (conversation_id, created_at desc);
create index messages_thread_idx on public.messages (conversation_id, thread_athlete_id, created_at desc);

create table public.conversation_reads (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  thread_key      text not null default '', -- '' = rozmowa / kanał grupy, uuid = wątek zawodnika w grupie
  last_read_at    timestamptz not null default now(),
  primary key (conversation_id, user_id, thread_key)
);

-- Nowa grupa → rozmowa grupy
create or replace function public.grupa_rozmowa()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.conversations (kind, group_id) values ('group', new.id);
  return new;
end $$;
create trigger chat_groups_rozmowa after insert on public.chat_groups
  for each row execute function public.grupa_rozmowa();
revoke all on function public.grupa_rozmowa() from public, anon, authenticated;

-- ---------- Funkcje pomocnicze ----------
create or replace function public.czy_w_grupie(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_group_members where group_id = p_group and user_id = auth.uid())
$$;

create or replace function public.czy_prowadzi_grupe(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_head_coach() or exists (
    select 1 from public.chat_group_members m join public.profiles p on p.id = m.user_id
    where m.group_id = p_group and m.user_id = auth.uid() and m.is_coach and p.is_active
  )
$$;

create or replace function public.moze_czytac(p_conv uuid, p_thread uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conv and (
      (c.kind = 'direct' and auth.uid() in (c.user_a, c.user_b))
      or (c.kind = 'group' and (
        (p_thread is null and (public.czy_w_grupie(c.group_id) or public.is_head_coach()))
        or (p_thread is not null and (p_thread = auth.uid() or public.czy_prowadzi_grupe(c.group_id)))
      ))
    )
  )
$$;

create or replace function public.moze_pisac(p_conv uuid, p_thread uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conv and (
      (c.kind = 'direct' and p_thread is null and auth.uid() in (c.user_a, c.user_b))
      or (c.kind = 'group' and (
        (p_thread is null and public.czy_prowadzi_grupe(c.group_id))
        or (p_thread = auth.uid() and public.czy_w_grupie(c.group_id))
        or (p_thread is not null and public.czy_prowadzi_grupe(c.group_id)
            and exists (select 1 from public.chat_group_members m where m.group_id = c.group_id and m.user_id = p_thread))
      ))
    )
  )
$$;

-- Kto z kim może pisać 1:1: trener główny – wszyscy; motoryczny – przypisani zawodnicy i trener główny;
-- zawodnik – trener główny i jego trener motoryczny. Zawodnicy między sobą – nie.
create or replace function public.moze_rozmawiac(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  with a as (select role from public.profiles where id = p_a and is_active),
       b as (select role from public.profiles where id = p_b and is_active)
  select p_a <> p_b and exists (select 1 from a) and exists (select 1 from b) and (
    (select role from a) = 'head_coach' or (select role from b) = 'head_coach'
    or ((select role from a) = 'sc_coach' and (select role from b) = 'athlete'
        and exists (select 1 from public.sc_assignments s where s.sc_coach_id = p_a and s.athlete_id = p_b))
    or ((select role from b) = 'sc_coach' and (select role from a) = 'athlete'
        and exists (select 1 from public.sc_assignments s where s.sc_coach_id = p_b and s.athlete_id = p_a))
  )
$$;

-- Rozmowa 1:1 z osobą (tworzy, jeśli nie istnieje)
create or replace function public.rozmowa_z(p_user uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_a uuid := least(auth.uid(), p_user);
  v_b uuid := greatest(auth.uid(), p_user);
  v_id uuid;
begin
  if not public.moze_rozmawiac(auth.uid(), p_user) then
    raise exception 'Brak uprawnień do rozmowy';
  end if;
  select id into v_id from public.conversations where kind = 'direct' and user_a = v_a and user_b = v_b;
  if v_id is null then
    insert into public.conversations (kind, user_a, user_b) values ('direct', v_a, v_b)
    on conflict (user_a, user_b) where kind = 'direct' do nothing
    returning id into v_id;
    if v_id is null then
      select id into v_id from public.conversations where kind = 'direct' and user_a = v_a and user_b = v_b;
    end if;
  end if;
  return v_id;
end $$;

-- Nieprzeczytane wiadomości (widoczne dla wywołującego – RLS), w podziale na rozmowy i wątki
create or replace function public.nieprzeczytane()
returns table (conversation_id uuid, thread_key text, liczba bigint)
language sql stable security invoker set search_path = '' as $$
  select m.conversation_id, coalesce(m.thread_athlete_id::text, '') as thread_key, count(*)
  from public.messages m
  left join public.conversation_reads r
    on r.conversation_id = m.conversation_id and r.user_id = auth.uid()
   and r.thread_key = coalesce(m.thread_athlete_id::text, '')
  where m.sender_id <> auth.uid()
    and m.created_at > now() - interval '90 days'
    and m.created_at > coalesce(r.last_read_at, '-infinity')
  group by 1, 2
$$;

revoke all on function public.czy_w_grupie(uuid), public.czy_prowadzi_grupe(uuid), public.moze_czytac(uuid, uuid),
  public.moze_pisac(uuid, uuid), public.moze_rozmawiac(uuid, uuid), public.rozmowa_z(uuid), public.nieprzeczytane() from public, anon;
grant execute on function public.czy_w_grupie(uuid), public.czy_prowadzi_grupe(uuid), public.moze_czytac(uuid, uuid),
  public.moze_pisac(uuid, uuid), public.moze_rozmawiac(uuid, uuid), public.rozmowa_z(uuid), public.nieprzeczytane() to authenticated;

-- ---------- Komunikaty ----------
create table public.announcements (
  id         uuid primary key default gen_random_uuid(),
  author_id  uuid references public.profiles (id) on delete set null,
  title      text not null check (length(title) between 1 and 120),
  body       text not null check (length(body) between 1 and 4000),
  audience   text not null default '', -- opis odbiorców do listy u trenera
  created_at timestamptz not null default now()
);

create table public.announcement_recipients (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  athlete_id      uuid not null references public.profiles (id) on delete cascade,
  read_at         timestamptz,
  primary key (announcement_id, athlete_id)
);
create index announcement_recipients_athlete_idx on public.announcement_recipients (athlete_id, read_at);

-- ---------- Pliki i badania ----------
create table public.athlete_files (
  id           uuid primary key default gen_random_uuid(),
  athlete_id   uuid not null references public.profiles (id) on delete cascade,
  uploaded_by  uuid references public.profiles (id) on delete set null,
  category     text not null default 'Inne',
  title        text not null check (length(title) between 1 and 160),
  test_date    date,
  storage_path text not null unique,
  mime         text,
  size_bytes   integer,
  metrics      jsonb not null default '{}'::jsonb, -- kluczowe wartości badania (FTP, LT1, LT2, VO2max…)
  note         text check (note is null or length(note) <= 2000),
  created_at   timestamptz not null default now()
);
create index athlete_files_athlete_idx on public.athlete_files (athlete_id, test_date desc);

create or replace function public.ma_zgode_zdrowie(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select granted from public.current_consents where user_id = p_user and type = 'health_data'), false)
$$;
revoke all on function public.ma_zgode_zdrowie(uuid) from public, anon;
grant execute on function public.ma_zgode_zdrowie(uuid) to authenticated, service_role;

-- ---------- Powiadomienia push ----------
create table public.push_subscriptions (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

create table public.notification_prefs (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  chat       boolean not null default true,
  komunikaty boolean not null default true,
  plan       boolean not null default true,
  alerty     boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Klucze VAPID w Vault (generuje je serwer przy pierwszej wysyłce; prywatny nie opuszcza serwera)
create or replace function public.klucze_vapid()
returns jsonb language sql stable security definer set search_path = '' as $$
  select (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_keys' limit 1)::jsonb
$$;
create or replace function public.ustaw_klucze_vapid(p_klucze jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_klucze is null or p_klucze ->> 'publicKey' is null or p_klucze -> 'privateJwk' is null then
    raise exception 'Nieprawidłowe klucze';
  end if;
  if exists (select 1 from vault.secrets where name = 'vapid_keys') then
    return; -- nie nadpisujemy istniejących kluczy (subskrypcje by przestały działać)
  end if;
  perform vault.create_secret(p_klucze::text, 'vapid_keys', 'Klucze Web Push (VAPID)');
end $$;
revoke all on function public.klucze_vapid(), public.ustaw_klucze_vapid(jsonb) from public, anon, authenticated;
grant execute on function public.klucze_vapid(), public.ustaw_klucze_vapid(jsonb) to service_role;

-- ---------- Uprawnienia ----------
grant select, insert, update, delete on public.chat_groups, public.chat_group_members to authenticated;
grant select on public.conversations to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert, update on public.conversation_reads to authenticated;
grant select, insert, delete on public.announcements to authenticated;
grant select, insert, delete on public.announcement_recipients to authenticated;
grant update (read_at) on public.announcement_recipients to authenticated;
grant select, insert, update, delete on public.athlete_files to authenticated;
grant select, insert, update, delete on public.push_subscriptions, public.notification_prefs to authenticated;

grant select, insert, update, delete on public.chat_groups, public.chat_group_members, public.conversations, public.messages,
  public.conversation_reads, public.announcements, public.announcement_recipients, public.athlete_files,
  public.push_subscriptions, public.notification_prefs to service_role;
grant usage, select on all sequences in schema public to service_role, authenticated;

alter table public.chat_groups             enable row level security;
alter table public.chat_group_members      enable row level security;
alter table public.conversations           enable row level security;
alter table public.messages                enable row level security;
alter table public.conversation_reads      enable row level security;
alter table public.announcements           enable row level security;
alter table public.announcement_recipients enable row level security;
alter table public.athlete_files           enable row level security;
alter table public.push_subscriptions      enable row level security;
alter table public.notification_prefs      enable row level security;

-- Grupy: trener główny zarządza; członkowie widzą swoje grupy; prowadzący widzi skład grupy
create policy grupy_select on public.chat_groups for select to authenticated
  using (public.is_head_coach() or public.czy_w_grupie(id));
create policy grupy_zapis on public.chat_groups for all to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());
create policy czlonkowie_select on public.chat_group_members for select to authenticated
  using (public.is_head_coach() or user_id = auth.uid() or public.czy_prowadzi_grupe(group_id));
create policy czlonkowie_zapis on public.chat_group_members for all to authenticated
  using (public.is_head_coach()) with check (public.is_head_coach());

create policy rozmowy_select on public.conversations for select to authenticated
  using (
    (kind = 'direct' and auth.uid() in (user_a, user_b))
    or (kind = 'group' and (public.is_head_coach() or public.czy_w_grupie(group_id)))
  );

create policy wiadomosci_select on public.messages for select to authenticated
  using (public.moze_czytac(conversation_id, thread_athlete_id));
create policy wiadomosci_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.moze_pisac(conversation_id, thread_athlete_id));

create policy odczyty_wlasne on public.conversation_reads for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy komunikaty_select on public.announcements for select to authenticated
  using (public.is_head_coach() or exists (
    select 1 from public.announcement_recipients r where r.announcement_id = announcements.id and r.athlete_id = auth.uid()
  ));
create policy komunikaty_insert on public.announcements for insert to authenticated with check (public.is_head_coach());
create policy komunikaty_delete on public.announcements for delete to authenticated using (public.is_head_coach());
create policy odbiorcy_select on public.announcement_recipients for select to authenticated
  using (public.is_head_coach() or athlete_id = auth.uid());
create policy odbiorcy_insert on public.announcement_recipients for insert to authenticated with check (public.is_head_coach());
create policy odbiorcy_delete on public.announcement_recipients for delete to authenticated using (public.is_head_coach());
create policy odbiorcy_przeczytane on public.announcement_recipients for update to authenticated
  using (athlete_id = auth.uid()) with check (athlete_id = auth.uid());

-- Badania: trener główny; zawodnik – własne, tylko ze zgodą na dane o zdrowiu. Trener motoryczny – brak.
create policy pliki_select on public.athlete_files for select to authenticated
  using (public.is_head_coach() or (athlete_id = auth.uid() and public.ma_zgode_zdrowie(auth.uid())));
create policy pliki_insert on public.athlete_files for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and (public.is_head_coach() or (athlete_id = auth.uid() and public.ma_zgode_zdrowie(auth.uid())))
  );
create policy pliki_update on public.athlete_files for update to authenticated
  using (public.is_head_coach() or (athlete_id = auth.uid() and uploaded_by = auth.uid() and public.ma_zgode_zdrowie(auth.uid())))
  with check (public.is_head_coach() or (athlete_id = auth.uid() and uploaded_by = auth.uid()));
create policy pliki_delete on public.athlete_files for delete to authenticated
  using (public.is_head_coach() or (athlete_id = auth.uid() and uploaded_by = auth.uid()));

create policy push_wlasne on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy prefs_wlasne on public.notification_prefs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- Realtime (czat) ----------
alter publication supabase_realtime add table public.messages;

-- ---------- Magazyn plików (prywatny; wgrywanie i pobieranie przez podpisane linki z serwera) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('pliki', 'pliki', false, 26214400), ('czat', 'czat', false, 15728640)
on conflict (id) do nothing;

-- ---------- Dane startowe ----------
insert into public.chat_groups (name) values ('Siłownia');
update public.app_settings
set company = company || jsonb_build_object('file_categories', jsonb_build_array(
  'Badanie krwi', 'Test wysiłkowy', 'Spiroergometria', 'Test mleczanowy', 'Bike fitting', 'Inne'))
where id = 1 and not (company ? 'file_categories');
