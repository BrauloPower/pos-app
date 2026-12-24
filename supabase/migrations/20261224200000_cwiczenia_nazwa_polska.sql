-- Nazwa ćwiczenia jest angielska (name), a polskie tłumaczenie pokazujemy w nawiasie.
alter table public.exercises
  add column name_pl text check (name_pl is null or length(btrim(name_pl)) between 1 and 120);
grant insert (name_pl), update (name_pl) on public.exercises to authenticated;
