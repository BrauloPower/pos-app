import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Klient administracyjny (service role) – OMIJA RLS.
 * Używać wyłącznie w akcjach serwera, PO sprawdzeniu roli wywołującego (requireRole).
 * Zastosowania w Etapie 1: wysyłka zaproszeń, dezaktywacja kont.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Brak SUPABASE_SERVICE_ROLE_KEY w .env.local");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
