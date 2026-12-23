-- Zmieniona treść zgody na AI (wersja 5 w lib/zgody.ts). Zgoda liczy się tylko na obecną treść.
create or replace function public.ma_zgode_ai(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (public.is_head_coach() or p_user = (select auth.uid()))
    and coalesce((select granted from public.current_consents where user_id = p_user and type::text = 'health_data'), false)
    and coalesce((select granted and document_version = '5' from public.current_consents where user_id = p_user and type::text = 'ai'), false)
$$;
