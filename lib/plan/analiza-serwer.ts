import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dodajDni, poniedzialek } from "@/lib/daty";
import { analizuj, type Analiza } from "./analiza";
import { brakujacyTss } from "./obciazenie";

/** Zbiera liczby zawodnika z ostatnich 7 tygodni i uruchamia reguły. Tylko dla trenera głównego (RLS). */
export async function analizaZawodnika(supabase: SupabaseClient, athleteId: string, dzis: string): Promise<Analiza> {
  const od = dodajDni(poniedzialek(dzis), -42);
  const od14 = dodajDni(dzis, -14);
  const [akt, well, plan, planIcu, notatka, zawody, reguly] = await Promise.all([
    supabase.from("activities").select("id, day, training_load, realization_pct, intervals_ok_pct, rpe, feel, plan_id, app_plan_id").eq("athlete_id", athleteId).gte("day", od).lte("day", dzis),
    supabase.from("wellness").select("day, hrv, resting_hr, sleep_secs, ctl, atl").eq("athlete_id", athleteId).gte("day", dodajDni(od, -1)).lte("day", dzis),
    supabase.from("plan_items").select("id, day").eq("athlete_id", athleteId).gte("day", od14).lt("day", dzis),
    supabase.from("planned_workouts").select("id, day").eq("athlete_id", athleteId).is("external_id", null).gte("day", od14).lt("day", dzis),
    supabase.from("weekly_notes").select("week_start, wellbeing").eq("athlete_id", athleteId).order("week_start", { ascending: false }).limit(1),
    supabase.from("races").select("name, day, priority").eq("athlete_id", athleteId).gte("day", dzis).lte("day", dodajDni(dzis, 14)),
    supabase.from("alert_rules").select("key, threshold"),
  ]);
  const n = (x: unknown) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? null : Number(x));
  const prog = (klucz: string, domyslnie: number) => n((reguly.data ?? []).find((r) => r.key === klucz)?.threshold) ?? domyslnie;
  const zrobione = new Set((akt.data ?? []).flatMap((a) => [a.plan_id, a.app_plan_id]).filter(Boolean) as string[]);
  const well2 = (well.data ?? []).map((x) => ({ day: x.day as string, hrv: n(x.hrv), tetno: n(x.resting_hr), sen: n(x.sleep_secs), ctl: n(x.ctl), atl: n(x.atl) }));
  const brak = brakujacyTss((akt.data ?? []).map((a) => ({ id: a.id as string, day: a.day as string, tss: n(a.training_load) })), well2, dzis);
  return analizuj({
    dzis,
    treningi: [
      ...(akt.data ?? []).map((a) => ({ day: a.day as string, tss: n(a.training_load), realizacja: n(a.intervals_ok_pct) ?? n(a.realization_pct), rpe: n(a.rpe), odczucie: n(a.feel) })),
      ...[...brak.dni].map(([day, tss]) => ({ day, tss, realizacja: null, rpe: null, odczucie: null })),
    ],
    wellness: well2,
    plan: [...(plan.data ?? []), ...(planIcu.data ?? [])].map((p) => ({ day: p.day as string, zrobiony: zrobione.has(p.id as string) })),
    notatka: (notatka.data?.[0] as { week_start: string; wellbeing: number } | undefined) ?? null,
    zawody: (zawody.data ?? []) as { name: string; day: string; priority: string | null }[],
    progi: { hrv: prog("hrv_dev", 10), sen: prog("sleep", 6), realizacja: prog("interval_realization", 90) },
  });
}
