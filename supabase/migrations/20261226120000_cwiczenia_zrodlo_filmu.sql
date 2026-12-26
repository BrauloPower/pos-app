-- Źródło filmu 3D (autor i licencja), pokazywane drobnym drukiem pod filmem.
alter table public.exercises
  add column animation_credit text check (animation_credit is null or length(animation_credit) between 1 and 400);
grant insert (animation_credit), update (animation_credit) on public.exercises to authenticated;
