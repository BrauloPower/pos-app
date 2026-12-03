import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { intervalsSkonfigurowane, klientIntervals } from "@/lib/intervals/client";
import { analizujAktywnosc } from "@/lib/intervals/sync";
import { krokiPlanu, type WynikInterwalu } from "@/lib/intervals/analiza";
import type { InterwalAktywnosci } from "@/lib/intervals/mapowanie";
import { dodajDni, dzisiaj, poniedzialek } from "@/lib/daty";

export type Aktywnosc = {
  id: string;
  athlete_id: string;
  start_local: string;
  day: string;
  sport: string | null;
  name: string | null;
  description: string | null;
  moving_time: number | null;
  distance: number | null;
  elevation_gain: number | null;
  training_load: number | null;
  power_load: number | null;
  hr_load: number | null;
  pace_load: number | null;
  intensity: number | null;
  avg_watts: number | null;
  np_watts: number | null;
  max_watts: number | null;
  kj: number | null;
  kj_above_ftp: number | null;
  calories: number | null;
  ftp: number | null;
  eftp: number | null;
  variability_index: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  lthr: number | null;
  decoupling: number | null;
  efficiency_factor: number | null;
  hrrc: number | null;
  avg_speed: number | null;
  gap_speed: number | null;
  avg_cadence: number | null;
  avg_stride: number | null;
  rpe: number | null;
  feel: number | null;
  ctl: number | null;
  atl: number | null;
  polarization: number | null;
  power_zone_times: unknown;
  hr_zone_times: unknown;
  pace_zone_times: unknown;
  intervals: InterwalAktywnosci[] | null;
  plan_id: string | null;
  realization_pct: number | null;
  intervals_ok_pct: number | null;
  interval_results: WynikInterwalu[] | null;
  analyzed_at: string | null;
};

export type Plan = {
  id: string;
  day: string;
  sport: string | null;
  name: string | null;
  description: string | null;
  moving_time: number | null;
  training_load: number | null;
  workout_doc: Record<string, unknown> | null;
  paired_activity_id: string | null;
};

export type AlertRaportu = { id: number; rule_key: string; day: string; activity_id: string | null; title: string; detail: string | null; severity: string; resolved_at: string | null };
export type Wellness = Record<string, number | string | null> & { day: string };

/** Sekundy w strefach z pola intervals.icu (lista liczb albo [{id, secs}]). */
export function strefy(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => (typeof x === "number" ? x : typeof x === "object" && x && "secs" in x ? Number((x as { secs: unknown }).secs) : 0))
    .filter((x) => Number.isFinite(x));
}

export async function daneTreningu(athleteId: string, activityId?: string) {
  const supabase = await createClient();
  const { data: lista } = await supabase
    .from("activities")
    .select("id, day, name, sport, realization_pct")
    .eq("athlete_id", athleteId)
    .gte("day", dodajDni(dzisiaj(), -90))
    .order("start_local", { ascending: false })
    .limit(60);

  const id = activityId ?? (lista?.[0]?.id as string | undefined);
  if (!id) return { lista: lista ?? [], aktywnosc: null };

  let { data: akt } = await supabase.from("activities").select("*").eq("id", id).eq("athlete_id", athleteId).maybeSingle();
  if (!akt) return { lista: lista ?? [], aktywnosc: null };

  // Starszy trening bez analizy – analizujemy przy pierwszym otwarciu.
  if (!akt.analyzed_at && intervalsSkonfigurowane()) {
    try {
      await analizujAktywnosc(createAdminClient(), klientIntervals(), id);
      ({ data: akt } = await supabase.from("activities").select("*").eq("id", id).maybeSingle());
    } catch {
      // raport pokaże dane bez analizy
    }
  }
  const aktywnosc = akt as Aktywnosc;

  const [{ data: plan }, { data: przebieg }, { data: alerty }, { data: well }] = await Promise.all([
    aktywnosc.plan_id ? supabase.from("planned_workouts").select("*").eq("id", aktywnosc.plan_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("activity_streams").select("step_secs, streams").eq("activity_id", id).maybeSingle(),
    supabase.from("alerts").select("*").eq("activity_id", id).order("created_at"),
    supabase.from("wellness").select("*").eq("athlete_id", athleteId).eq("day", aktywnosc.day).maybeSingle(),
  ]);

  return {
    lista: lista ?? [],
    aktywnosc,
    plan: plan as Plan | null,
    przebiegi: (przebieg?.streams ?? null) as Record<string, (number | null)[]> | null,
    alerty: (alerty ?? []) as AlertRaportu[],
    wellnessDnia: well as Wellness | null,
  };
}

export async function daneTygodnia(athleteId: string, pon: string) {
  const supabase = await createClient();
  const nd = dodajDni(pon, 6);
  const dzis = dzisiaj();
  const [{ data: akt }, { data: plan }, { data: well }, { data: alerty }, { data: pmc }] = await Promise.all([
    supabase.from("activities").select("*").eq("athlete_id", athleteId).gte("day", pon).lte("day", nd).order("start_local"),
    supabase.from("planned_workouts").select("*").eq("athlete_id", athleteId).gte("day", pon).lte("day", nd).order("day"),
    supabase.from("wellness").select("*").eq("athlete_id", athleteId).gte("day", pon).lte("day", nd).order("day"),
    supabase.from("alerts").select("*").eq("athlete_id", athleteId).gte("day", pon).lte("day", nd).order("day", { ascending: false }),
    supabase.from("wellness").select("day, ctl, atl").eq("athlete_id", athleteId).gte("day", dodajDni(nd, -90)).lte("day", nd).order("day"),
  ]);
  return {
    pon,
    nd,
    biezacy: poniedzialek(dzis) === pon,
    doDnia: poniedzialek(dzis) === pon ? dzis : nd,
    aktywnosci: (akt ?? []) as Aktywnosc[],
    plan: (plan ?? []) as Plan[],
    wellness: (well ?? []) as Wellness[],
    alerty: (alerty ?? []) as AlertRaportu[],
    pmc: (pmc ?? []) as { day: string; ctl: number | null; atl: number | null }[],
  };
}

/** Pasma celu z planu na osi czasu (do wykresu przebiegu). */
export function pasmaPlanu(plan: Plan | null, akt: Aktywnosc, prog = 90) {
  if (!plan?.workout_doc) return [];
  const kroki = krokiPlanu(plan.workout_doc, akt.ftp, akt.lthr);
  const wyniki = new Map((akt.interval_results ?? []).map((w) => [w.n, w]));
  let t = 0;
  const out: { od: number; do: number; x0: number; x1: number; ok: boolean | null; rodzaj: string }[] = [];
  for (const k of kroki) {
    if (k.cel) {
      const w = wyniki.get(k.n);
      out.push({ od: k.cel.od, do: k.cel.do, x0: t, x1: t + k.sekundy, ok: w?.w_zakresie_pct == null ? null : w.w_zakresie_pct >= prog, rodzaj: k.cel.rodzaj });
    }
    t += k.sekundy;
  }
  return out;
}
