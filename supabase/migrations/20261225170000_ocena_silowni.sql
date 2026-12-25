-- Moduł „Trening siłowy”, etap 5: samopoczucie, RPE, uwaga i rozmowa pod treningiem.

-- Oceny z siłowni widzi też trener motoryczny. Mówi o tym treść zgody zdrowotnej od wersji 2.
create or replace function public.ma_zgode_silownia(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select granted and document_version <> '1' from public.current_consents where user_id = p_user and type = 'health_data'
  ), false)
$$;
revoke all on function public.ma_zgode_silownia(uuid) from public, anon;
grant execute on function public.ma_zgode_silownia(uuid) to authenticated, service_role;

alter policy wpisy_insert on public.workout_logs with check (
  (select public.is_head_coach())
  or (athlete_id = (select auth.uid()) and public.program_zawodnika(public.program_sesji(program_session_id))
      and ((feeling is null and rpe is null and athlete_note is null) or public.ma_zgode_silownia((select auth.uid()))))
);
alter policy wpisy_update on public.workout_logs with check (
  (select public.is_head_coach())
  or (athlete_id = (select auth.uid())
      and ((feeling is null and rpe is null and athlete_note is null) or public.ma_zgode_silownia((select auth.uid()))))
);
alter policy uwagi_insert on public.log_comments with check (
  author_id = (select auth.uid()) and public.wpis_widoczny(workout_log_id)
  and ((select public.my_role()) <> 'athlete' or public.ma_zgode_silownia((select auth.uid())))
);

-- Kiedy zawodnik napisał uwagę; ustawia baza, więc nie da się tego podać z zewnątrz
alter table public.workout_logs add column if not exists note_at timestamptz;

create or replace function public.workout_logs_spojnosc()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_athlete uuid;
  v_tygodnie integer;
begin
  if tg_op = 'UPDATE' then
    if new.athlete_id is distinct from old.athlete_id or new.program_session_id is distinct from old.program_session_id
       or new.week_no is distinct from old.week_no then
      raise exception 'Wpisu nie można przenieść do innej sesji.';
    end if;
    new.created_at := old.created_at;
    new.note_at := case when new.athlete_note is null then null
                        when new.athlete_note is distinct from old.athlete_note then now()
                        else old.note_at end;
    return new;
  end if;
  select p.athlete_id, p.cycle_weeks into v_athlete, v_tygodnie
  from public.program_sessions s join public.programs p on p.id = s.program_id where s.id = new.program_session_id;
  if v_athlete is null or v_athlete <> new.athlete_id then
    raise exception 'Ta sesja nie należy do programu zawodnika.';
  end if;
  if new.week_no > v_tygodnie then
    raise exception 'Cykl ma tylko % tyg.', v_tygodnie;
  end if;
  new.created_at := now(); -- od tej chwili liczy się czas na poprawki
  new.note_at := case when new.athlete_note is null then null else now() end;
  return new;
end $$;

-- Kto do kiedy przeczytał rozmowę pod treningiem (każdy widzi i zmienia tylko swój znacznik)
create table if not exists public.log_reads (
  workout_log_id uuid not null references public.workout_logs (id) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  read_at        timestamptz not null default now(),
  primary key (workout_log_id, user_id)
);
create index if not exists log_reads_osoba_idx on public.log_reads (user_id);
alter table public.log_reads enable row level security;
revoke all on public.log_reads from anon, authenticated;
grant select, insert, update on public.log_reads to authenticated;
grant select, insert, update, delete on public.log_reads to service_role;
create policy przeczytane_select on public.log_reads for select to authenticated using (user_id = (select auth.uid()));
create policy przeczytane_insert on public.log_reads for insert to authenticated
  with check (user_id = (select auth.uid()) and public.wpis_widoczny(workout_log_id));
create policy przeczytane_update on public.log_reads for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.wpis_widoczny(workout_log_id));
