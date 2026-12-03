-- Ustawia sekret harmonogramu w Vault. Wywołuje tylko serwer (service_role), np. skrypt npm run cron:sekret.
create or replace function public.ustaw_sekret_cron(p_sekret text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_sekret is null or length(p_sekret) < 20 or p_sekret ~ '\s' then
    raise exception 'Nieprawidłowy sekret';
  end if;
  delete from vault.secrets where name = 'cron_secret';
  perform vault.create_secret(p_sekret, 'cron_secret', 'Sekret wywołania /api/cron/sync (CRON_SECRET)');
end $$;

revoke all on function public.ustaw_sekret_cron(text) from public, anon, authenticated;
grant execute on function public.ustaw_sekret_cron(text) to service_role;
