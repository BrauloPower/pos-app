-- Agent AI: połączenie bezpośrednio z Anthropic (drugi klucz w Vault) i nowa treść zgody.
-- Dane mogą być teraz przetwarzane poza UE, więc liczy się tylko zgoda na treść w wersji 2 (lib/zgody.ts).

create or replace function public.ustaw_sekret_aplikacji(p_nazwa text, p_wartosc text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_nazwa not in ('stripe_secret_key', 'stripe_webhook_secret', 'fakturowo_api_id', 'bedrock_api_key', 'anthropic_api_key') then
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
  where name = p_nazwa and p_nazwa in ('stripe_secret_key', 'stripe_webhook_secret', 'fakturowo_api_id', 'bedrock_api_key', 'anthropic_api_key') limit 1
$$;

create or replace function public.ma_zgode_ai(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (public.is_head_coach() or p_user = (select auth.uid()))
    and coalesce((select granted from public.current_consents where user_id = p_user and type::text = 'health_data'), false)
    and coalesce((select granted and document_version = '2' from public.current_consents where user_id = p_user and type::text = 'ai'), false)
$$;
