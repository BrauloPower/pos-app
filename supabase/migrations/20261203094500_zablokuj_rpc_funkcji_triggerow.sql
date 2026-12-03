-- Funkcje triggerów nie mogą być wywoływane przez API (/rest/v1/rpc)
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.handle_user_email_change() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
-- Funkcje pomocnicze RLS: tylko dla zalogowanych (zwracają wyłącznie informację o wywołującym)
revoke all on function public.my_role() from anon;
revoke all on function public.is_head_coach() from anon;
revoke all on function public.is_sc_coach_of(uuid) from anon;
