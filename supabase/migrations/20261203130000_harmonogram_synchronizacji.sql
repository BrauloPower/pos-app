-- Synchronizacja intervals.icu co 30 minut: pg_cron wywołuje /api/cron/sync w aplikacji.
-- Sekret wywołania trzymany w Supabase Vault pod nazwą 'cron_secret' (taki sam jak CRON_SECRET w Vercelu).
-- Przy zmianie domeny aplikacji zaktualizuj adres poniżej (cron.alter_job albo ponowne cron.schedule).
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'synchronizacja-intervals',
  '*/30 * * * *',
  $$
  select net.http_get(
    url := 'https://pos-app-one-omega.vercel.app/api/cron/sync',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'), '')
    ),
    timeout_milliseconds := 300000
  )
  where exists (select 1 from vault.decrypted_secrets where name = 'cron_secret');
  $$
);
