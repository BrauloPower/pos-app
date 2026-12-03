-- Aplikacja sprawdza sekret harmonogramu bezpośrednio w Vault (bez zmiennej CRON_SECRET w Vercelu).
create or replace function public.sprawdz_sekret_cron(p_sekret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'cron_secret' and p_sekret is not null and length(p_sekret) >= 20 and decrypted_secret = p_sekret
  )
$$;
revoke all on function public.sprawdz_sekret_cron(text) from public, anon, authenticated;
grant execute on function public.sprawdz_sekret_cron(text) to service_role;

-- ID trenera w intervals.icu w ustawieniach (zamiast zmiennej INTERVALS_COACH_ID w Vercelu)
update public.app_settings set company = company || jsonb_build_object('intervals_coach_id', 'i281398') where id = 1;
