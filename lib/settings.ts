import "server-only";
import { cache } from "react";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import type { DaneFirmy, UstawieniaAplikacji, WidocznoscModulu } from "@/lib/types";
import { MODULY } from "@/lib/moduly";

// Zapas używany tylko, gdy baza jest nieosiągalna. Właściwe wartości są w tabeli app_settings
// i trener zmienia je w Ustawieniach.
const PUSTA_FIRMA: DaneFirmy = {
  name: "Performance Lab",
  short_name: "",
  app_description: "",
  logo_url: "/logo.png",
  legal_name: "",
  nip: "",
  address: "",
  email: "",
  phone: "",
  bank_account: "",
  terms_url: "",
  privacy_url: "",
};

export const getAppSettings = cache(async (): Promise<UstawieniaAplikacji> => {
  const domyslneModuly: Record<string, WidocznoscModulu> = Object.fromEntries(
    MODULY.map((m) => [m.klucz, { trener: true, zawodnik: true }])
  );
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { company: PUSTA_FIRMA, modules: domyslneModuly };

  const supabase = createAnonClient(url, key, { auth: { persistSession: false } });
  const { data } = await supabase.from("app_settings").select("company, modules").eq("id", 1).maybeSingle();

  return {
    company: { ...PUSTA_FIRMA, ...((data?.company as Partial<DaneFirmy>) ?? {}) },
    modules: { ...domyslneModuly, ...((data?.modules as Record<string, WidocznoscModulu>) ?? {}) },
  };
});

export function modulWidoczny(
  ustawienia: UstawieniaAplikacji,
  klucz: string,
  dla: keyof WidocznoscModulu
): boolean {
  return ustawienia.modules[klucz]?.[dla] ?? true;
}
