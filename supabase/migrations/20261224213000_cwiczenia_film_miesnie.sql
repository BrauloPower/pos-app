-- Film 3D ćwiczenia, pracujące mięśnie i typowe błędy.
alter table public.exercises
  add column animation_path text,
  add column primary_muscles text[] not null default '{}' check (cardinality(primary_muscles) <= 12),
  add column secondary_muscles text[] not null default '{}' check (cardinality(secondary_muscles) <= 12),
  add column mistakes text check (mistakes is null or length(mistakes) <= 2000),
  add constraint exercises_film_sciezka check (animation_path is null or (animation_path like id::text || '/%' and length(animation_path) <= 200));
grant insert (primary_muscles, secondary_muscles, mistakes),
      update (primary_muscles, secondary_muscles, mistakes, animation_path)
  on public.exercises to authenticated;

-- Magazyn filmów: prywatny, tylko wideo do 30 MB. Wgrywanie i odtwarzanie przez podpisane linki z serwera,
-- a kto widzi film, rozstrzyga RLS tabeli exercises (zawodnik: tylko ćwiczenia ze swojego programu).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cwiczenia', 'cwiczenia', false, 31457280, array['video/mp4', 'video/webm'])
on conflict (id) do nothing;
