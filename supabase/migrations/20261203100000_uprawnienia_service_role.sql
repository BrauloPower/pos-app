-- Nowe projekty Supabase nie nadają automatycznie uprawnień do tabel.
-- Klucz serwera (service_role / sb_secret) potrzebuje ich do zaproszeń i dezaktywacji kont.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.profiles, public.athlete_profiles, public.sc_assignments,
  public.invitations, public.consents, public.app_settings to service_role;
grant select on public.current_consents to service_role;
grant usage, select on all sequences in schema public to service_role;
