-- Agent AI: zgoda zawodnika, notatnik i pamięć trenera, baza wiedzy, zapis rozmów.
-- Wszystko poza zgodą widzi wyłącznie trener główny.

alter type public.consent_type add value if not exists 'ai';

-- Sekret z kluczem do modelu (Amazon Bedrock) trzymany tak jak klucz Stripe.
create or replace function public.ustaw_sekret_aplikacji(p_nazwa text, p_wartosc text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_nazwa not in ('stripe_secret_key', 'stripe_webhook_secret', 'fakturowo_api_id', 'bedrock_api_key') then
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
  where name = p_nazwa and p_nazwa in ('stripe_secret_key', 'stripe_webhook_secret', 'fakturowo_api_id', 'bedrock_api_key') limit 1
$$;

-- Agent może czytać dane zawodnika tylko przy obu zgodach: na dane o zdrowiu i na AI.
create or replace function public.ma_zgode_ai(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (public.is_head_coach() or p_user = (select auth.uid()))
    and coalesce((select granted from public.current_consents where user_id = p_user and type::text = 'health_data'), false)
    and coalesce((select granted from public.current_consents where user_id = p_user and type::text = 'ai'), false)
$$;
revoke all on function public.ma_zgode_ai(uuid) from public, anon;
grant execute on function public.ma_zgode_ai(uuid) to authenticated;

-- ---------- Notatnik i pamięć ----------
create table public.ai_memory (
  id          uuid primary key default gen_random_uuid(),
  athlete_id  uuid references public.profiles (id) on delete cascade,   -- null = zasada trenera dla wszystkich
  category    text not null default 'Inne' check (length(category) between 1 and 60),
  content     text not null check (length(content) between 1 and 1500),
  status      text not null default 'aktywna' check (status in ('aktywna', 'propozycja', 'odrzucona')),
  origin      text not null default 'trener' check (origin in ('trener', 'agent')),  -- kto to stwierdził
  basis       text check (basis is null or length(basis) <= 500),        -- na jakiej podstawie (daty, liczby)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index ai_memory_athlete_idx on public.ai_memory (athlete_id, status);
create trigger ai_memory_touch before update on public.ai_memory for each row execute function public.touch_updated_at();

-- ---------- Baza wiedzy ----------
create table public.knowledge_docs (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(title) between 1 and 200),
  source      text check (source is null or length(source) <= 500),      -- autorzy, rok, czasopismo, link
  kind        text not null default 'nauka' check (kind in ('trener', 'nauka')),  -- trener = własna metodyka, ważniejsza
  active      boolean not null default true,
  chars       integer not null default 0,
  created_at  timestamptz not null default now()
);
create table public.knowledge_chunks (
  doc_id   uuid not null references public.knowledge_docs (id) on delete cascade,
  n        integer not null,
  content  text not null check (length(content) between 1 and 6000),
  tsv      tsvector generated always as (to_tsvector('simple', content)) stored,
  primary key (doc_id, n)
);
create index knowledge_chunks_tsv_idx on public.knowledge_chunks using gin (tsv);

-- ---------- Rozmowy ----------
create table public.ai_messages (
  id          bigint generated always as identity primary key,
  session_id  uuid not null,
  athlete_id  uuid references public.profiles (id) on delete cascade,
  mode        text not null default 'analiza' check (mode in ('analiza', 'trening')),
  role        text not null check (role in ('user', 'assistant')),
  content     text not null check (length(content) <= 60000),
  extra       jsonb not null default '{}',   -- zaproponowane treningi, zapisana pamięć, użyte źródła
  usage       jsonb,                          -- zużycie tokenów i model
  created_at  timestamptz not null default now(),
  tsv         tsvector generated always as (to_tsvector('simple', left(content, 60000))) stored
);
create index ai_messages_session_idx on public.ai_messages (session_id, id);
create index ai_messages_athlete_idx on public.ai_messages (athlete_id, mode, id desc);
create index ai_messages_tsv_idx on public.ai_messages using gin (tsv);

-- Zapytanie z listy słów lub ich początków: „regener”, „próg” → regener:* | próg:*
create or replace function public.slowa_do_zapytania(p_slowa text[])
returns tsquery language sql immutable set search_path = '' as $$
  select to_tsquery('simple', nullif(string_agg(s || ':*', ' | '), ''))
  from (select distinct regexp_replace(lower(x), '[^[:alnum:]]', '', 'g') as s
        from unnest(p_slowa[1:24]) w, regexp_split_to_table(w, '\s+') x) q
  where length(s) between 2 and 40
$$;

create or replace function public.szukaj_wiedzy(p_slowa text[], p_ile integer default 6)
returns table (doc_id uuid, title text, source text, kind text, n integer, content text)
language sql stable security invoker set search_path = '' as $$
  select d.id, d.title, d.source, d.kind, c.n, c.content
  from public.knowledge_chunks c join public.knowledge_docs d on d.id = c.doc_id,
       public.slowa_do_zapytania(p_slowa) q
  where d.active and c.tsv @@ q
  order by (case when d.kind = 'trener' then 1.5 else 1 end) * ts_rank(c.tsv, q, 1) desc
  limit least(greatest(p_ile, 1), 12)
$$;

create or replace function public.szukaj_rozmow(p_athlete uuid, p_slowa text[], p_bez uuid default null, p_ile integer default 8)
returns table (created_at timestamptz, role text, content text)
language sql stable security invoker set search_path = '' as $$
  select m.created_at, m.role, left(m.content, 1200)
  from public.ai_messages m, public.slowa_do_zapytania(p_slowa) q
  where m.athlete_id is not distinct from p_athlete and m.session_id is distinct from p_bez and m.tsv @@ q
  order by ts_rank(m.tsv, q, 1) desc, m.id desc
  limit least(greatest(p_ile, 1), 15)
$$;
revoke all on function public.szukaj_wiedzy(text[], integer), public.szukaj_rozmow(uuid, text[], uuid, integer), public.slowa_do_zapytania(text[]) from public, anon;
grant execute on function public.szukaj_wiedzy(text[], integer), public.szukaj_rozmow(uuid, text[], uuid, integer), public.slowa_do_zapytania(text[]) to authenticated;

-- ---------- Uprawnienia: tylko trener główny ----------
revoke all on public.ai_memory, public.knowledge_docs, public.knowledge_chunks, public.ai_messages from anon, authenticated;
grant select, insert, update, delete on public.ai_memory, public.knowledge_docs, public.knowledge_chunks to authenticated;
grant select, insert, delete on public.ai_messages to authenticated;
grant select, insert, update, delete on public.ai_memory, public.knowledge_docs, public.knowledge_chunks, public.ai_messages to service_role;

alter table public.ai_memory        enable row level security;
alter table public.knowledge_docs   enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.ai_messages      enable row level security;

create policy pamiec_trener on public.ai_memory for all to authenticated
  using ((select public.is_head_coach())) with check ((select public.is_head_coach()));
create policy wiedza_trener on public.knowledge_docs for all to authenticated
  using ((select public.is_head_coach())) with check ((select public.is_head_coach()));
create policy fragmenty_trener on public.knowledge_chunks for all to authenticated
  using ((select public.is_head_coach())) with check ((select public.is_head_coach()));
create policy rozmowy_select on public.ai_messages for select to authenticated
  using ((select public.is_head_coach()));
create policy rozmowy_delete on public.ai_messages for delete to authenticated
  using ((select public.is_head_coach()));
-- Bez zgody zawodnika nie da się nawet zapisać rozmowy o nim
create policy rozmowy_insert on public.ai_messages for insert to authenticated
  with check ((select public.is_head_coach()) and (athlete_id is null or public.ma_zgode_ai(athlete_id)));
