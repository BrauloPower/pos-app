import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dodajDni, poniedzialek } from "@/lib/daty";
import { rodzajSportu } from "@/lib/format-sport";
import { ocenaZ } from "@/lib/ocena";
import type { UwagiSesji } from "@/lib/silownia/ocena";
import { wykonaniaSilowe } from "@/lib/silownia/wyniki-serwer";
import { analizuj, type Analiza } from "./analiza";
import { brakujacyTss } from "./obciazenie";
import { DNI_3_MIES, porownaj, type Porownanie } from "./porownanie";
import { strefyTreningu } from "./strefy-czas";

/** Zbiera liczby zawodnika z 3 miesięcy, porównuje z nimi ostatnie 6 tygodni i uruchamia reguły. Tylko dla trenera głównego (RLS). */
export async function analizaZawodnika(supabase: SupabaseClient, athleteId: string, dzis: string): Promise<{ analiza: Analiza; porownanie: Porownanie }> {
  const od = dodajDni(poniedzialek(dzis), -DNI_3_MIES);
  const od14 = dodajDni(dzis, -14);
  const [akt, well, plan, planIcu, notatka, zawody, reguly, pierwszy, silownia] = await Promise.all([
    supabase.from("activities").select("id, day, sport, moving_time, training_load, realization_pct, intervals_ok_pct, rpe, feel, plan_id, app_plan_id, power_zone_times, hr_zone_times, activity_feedback(feel, fatigue)").eq("athlete_id", athleteId).gte("day", od).lte("day", dzis),
    supabase.from("wellness").select("day, hrv, resting_hr, sleep_secs, ctl, atl").eq("athlete_id", athleteId).gte("day", dodajDni(od, -1)).lte("day", dzis),
    supabase.from("plan_items").select("id, day").eq("athlete_id", athleteId).gte("day", od14).lt("day", dzis),
    supabase.from("planned_workouts").select("id, day").eq("athlete_id", athleteId).is("external_id", null).gte("day", od14).lt("day", dzis),
    supabase.from("weekly_notes").select("week_start, wellbeing").eq("athlete_id", athleteId).order("week_start", { ascending: false }).limit(1),
    supabase.from("races").select("name, day, priority").eq("athlete_id", athleteId).gte("day", dzis).lte("day", dodajDni(dzis, 14)),
    supabase.from("alert_rules").select("key, threshold"),
    supabase.from("activities").select("day").eq("athlete_id", athleteId).order("day").limit(1),
    wykonaniaSilowe(supabase, { zawodnik: athleteId, od, do: dzis }),
  ]);
  const n = (x: unknown) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? null : Number(x));
  const prog = (klucz: string, domyslnie: number) => n((reguly.data ?? []).find((r) => r.key === klucz)?.threshold) ?? domyslnie;
  const zrobione = new Set([...(akt.data ?? []).flatMap((a) => [a.plan_id, a.app_plan_id]).filter(Boolean), ...silownia.keys()] as string[]);
  // RPE 9 bywa w planie siły, więc za źle zniesioną uznajemy dopiero sesję do upadku mięśniowego
  const odczucia = (u?: UwagiSesji) => ({ samopoczucie: u?.ocena.samopoczucie ?? null, rpe: (u?.ocena.rpe ?? 0) >= 10 ? 10 : null });
  const zSilowni = new Map([...silownia.values()].filter((s) => s.nagranie).map((s) => [s.nagranie!, odczucia(s.uwagi)]));
  const bezNagrania = [...silownia.values()].filter((s) => !s.nagranie).map((s) => ({ day: s.day, tss: s.tss ?? 0, ...odczucia(s.uwagi) }));
  const well2 = (well.data ?? []).map((x) => ({ day: x.day as string, hrv: n(x.hrv), tetno: n(x.resting_hr), sen: n(x.sleep_secs), ctl: n(x.ctl), atl: n(x.atl) }));
  const brak = brakujacyTss((akt.data ?? []).map((a) => ({ id: a.id as string, day: a.day as string, tss: n(a.training_load) })), well2, dzis);
  const treningi = (akt.data ?? []).map((a) => ({
    day: a.day as string,
    sport: a.sport as string | null,
    czas: n(a.moving_time),
    tss: n(a.training_load),
    realizacja: n(a.intervals_ok_pct) ?? n(a.realization_pct),
    rpe: n(a.rpe) ?? zSilowni.get(a.id as string)?.rpe ?? null,
    odczucie: n(a.feel),
    samopoczucie: ocenaZ(a)?.feel ?? zSilowni.get(a.id as string)?.samopoczucie ?? null,
    zmeczenie: ocenaZ(a)?.fatigue ?? null,
    power_zone_times: a.power_zone_times as unknown,
    hr_zone_times: a.hr_zone_times as unknown,
  }));
  const porownanie = porownaj(
    treningi,
    [...treningi.map((t) => ({ day: t.day, tss: t.tss ?? 0 })), ...[...brak.dni].map(([day, tss]) => ({ day, tss })), ...bezNagrania],
    well2,
    (pierwszy.data?.[0]?.day as string | undefined) ?? null,
    dzis
  );
  const analiza = analizuj({
    dzis,
    treningi: [
      ...treningi.map((t) => ({ day: t.day, tss: t.tss, realizacja: t.realizacja, rpe: t.rpe, odczucie: t.odczucie, samopoczucie: t.samopoczucie, zmeczenie: t.zmeczenie, strefy: rodzajSportu(t.sport) === "silownia" ? null : (strefyTreningu(t)?.sekundy ?? null) })),
      ...[...brak.dni].map(([day, tss]) => ({ day, tss, realizacja: null, rpe: null, odczucie: null })),
      ...bezNagrania.map((s) => ({ ...s, realizacja: null, odczucie: null })),
    ],
    wellness: well2,
    plan: [...(plan.data ?? []), ...(planIcu.data ?? [])].map((p) => ({ day: p.day as string, zrobiony: zrobione.has(p.id as string) })),
    notatka: (notatka.data?.[0] as { week_start: string; wellbeing: number } | undefined) ?? null,
    zawody: (zawody.data ?? []) as { name: string; day: string; priority: string | null }[],
    progi: { hrv: prog("hrv_dev", 10), sen: prog("sleep", 6), realizacja: prog("interval_realization", 90) },
    strefy: { szesc: porownanie.szesc.strefy.sekundy, trzy: porownanie.trzy.strefy.sekundy, bezDanych: porownanie.szesc.strefy.bezDanych, treningi: porownanie.szesc.treningi },
  });
  return { analiza, porownanie };
}
