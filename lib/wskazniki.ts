import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Widocznosc = { coach: boolean; athlete: boolean; dashboard: boolean };

/** Które wskaźniki pokazać (tabela metrics, edytowana w Ustawieniach). */
export const pobierzWskazniki = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("metrics").select("key, show_coach, show_athlete, show_dashboard");
  const m = new Map<string, Widocznosc>();
  for (const w of data ?? []) {
    m.set(w.key as string, { coach: w.show_coach as boolean, athlete: w.show_athlete as boolean, dashboard: w.show_dashboard as boolean });
  }
  return (klucz: string, dla: keyof Widocznosc) => m.get(klucz)?.[dla] ?? true;
});
