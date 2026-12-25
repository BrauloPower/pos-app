import "server-only";
import type { WykonanieSilowe } from "@/lib/silownia/wyniki";
import { wykonaniaSilowe } from "@/lib/silownia/wyniki-serwer";
import { KOLUMNY_OCENY, type Ocena } from "@/lib/ocena";
import { parsujKroki, workoutDoc } from "@/lib/plan/kroki";
import { progiDla, type ProgiSportow } from "@/lib/plan/progi";
import { progiZawodnika } from "@/lib/plan/progi-serwer";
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
  app_plan_id?: string | null;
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
  /** siłownia zapisana w aplikacji; bez nagrania z zegarka czas i TSS są z planu */
  silownia?: WykonanieSilowe;
};

export type AlertRaportu = { id: number; rule_key: string; day: string; activity_id: string | null; title: string; detail: string | null; severity: string; resolved_at: string | null };
export type Wellness = Record<string, number | string | null> & { day: string };

type WierszPlanuAplikacji = {
  id: string;
  day: string;
  sport: string;
  name: string;
  description: string | null;
  steps: unknown;
  duration_secs: number | null;
  tss_est: number | null;
};

/** Trening z planu aplikacji w kształcie planu z intervals.icu (raporty liczą jedno i drugie tak samo). */
function zPlanuAplikacji(p: WierszPlanuAplikacji, aktywnoscId: string | null, progi?: ProgiSportow): Plan {
  return {
    id: p.id,
    day: p.day,
    sport: p.sport,
    name: p.name,
    description: p.description,
    moving_time: p.duration_secs,
    training_load: p.tss_est,
    workout_doc: workoutDoc(parsujKroki(p.steps), progiDla(progi, p.sport).tempo),
    paired_activity_id: aktywnoscId,
  };
}

const KOLUMNY_PLANU = "id, day, sport, name, description, steps, duration_secs, tss_est";

/** Sekundy w strefach z pola intervals.icu (lista liczb albo [{id, secs}]). */
export function strefy(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x) => !(typeof x === "object" && x && (x as { id?: unknown }).id === "SS")) // sweet spot nakłada się na strefy 3–4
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

  const [{ data: plan }, { data: przebieg }, { data: alerty }, { data: well }, { data: ocena }] = await Promise.all([
    aktywnosc.app_plan_id
      ? supabase.from("plan_items").select(KOLUMNY_PLANU).eq("id", aktywnosc.app_plan_id).maybeSingle()
      : aktywnosc.plan_id
        ? supabase.from("planned_workouts").select("*").eq("id", aktywnosc.plan_id).maybeSingle()
        : Promise.resolve({ data: null }),
    supabase.from("activity_streams").select("step_secs, streams").eq("activity_id", id).maybeSingle(),
    supabase.from("alerts").select("*").eq("activity_id", id).order("created_at"),
    supabase.from("wellness").select("*").eq("athlete_id", athleteId).eq("day", aktywnosc.day).maybeSingle(),
    supabase.from("activity_feedback").select(KOLUMNY_OCENY).eq("activity_id", id).maybeSingle(),
  ]);

  const progi = plan && aktywnosc.app_plan_id ? await progiZawodnika(supabase, athleteId) : undefined;

  return {
    lista: lista ?? [],
    aktywnosc,
    plan: (plan && aktywnosc.app_plan_id ? zPlanuAplikacji(plan as WierszPlanuAplikacji, aktywnosc.id, progi) : plan) as Plan | null,
    przebiegi: (przebieg?.streams ?? null) as Record<string, (number | null)[]> | null,
    alerty: (alerty ?? []) as AlertRaportu[],
    wellnessDnia: well as Wellness | null,
    ocena: ocena as Ocena | null,
  };
}

export async function daneTygodnia(athleteId: string, pon: string) {
  const supabase = await createClient();
  const nd = dodajDni(pon, 6);
  const dzis = dzisiaj();
  const [{ data: akt }, { data: plan }, { data: planApp }, { data: well }, { data: alerty }, { data: pmc }, silownia] = await Promise.all([
    supabase.from("activities").select("*").eq("athlete_id", athleteId).gte("day", pon).lte("day", nd).order("start_local"),
    supabase.from("planned_workouts").select("*").eq("athlete_id", athleteId).gte("day", pon).lte("day", nd).is("external_id", null).order("day"),
    supabase.from("plan_items").select(KOLUMNY_PLANU).eq("athlete_id", athleteId).gte("day", pon).lte("day", nd).order("day").order("sort"),
    supabase.from("wellness").select("*").eq("athlete_id", athleteId).gte("day", pon).lte("day", nd).order("day"),
    supabase.from("alerts").select("*").eq("athlete_id", athleteId).gte("day", pon).lte("day", nd).order("day", { ascending: false }),
    supabase.from("wellness").select("day, ctl, atl").eq("athlete_id", athleteId).gte("day", dodajDni(nd, -90)).lte("day", nd).order("day"),
    wykonaniaSilowe(supabase, { zawodnik: athleteId, od: pon, do: nd, zSeriami: true }),
  ]);
  const zNagrania = new Map([...silownia.values()].flatMap((s) => (s.nagranie ? [[s.nagranie, s.plan] as const] : [])));
  return {
    pon,
    nd,
    biezacy: poniedzialek(dzis) === pon,
    doDnia: poniedzialek(dzis) === pon ? dzis : nd,
    // Trening z planu aplikacji: plan_id wskazuje na pozycję planu aplikacji.
    aktywnosci: ((akt ?? []) as Aktywnosc[]).map((a) => ({ ...a, plan_id: a.app_plan_id ?? zNagrania.get(a.id) ?? a.plan_id })),
    plan: [
      ...((planApp ?? []) as WierszPlanuAplikacji[]).map((p) =>
        ({ ...zPlanuAplikacji(p, ((akt ?? []) as Aktywnosc[]).find((a) => a.app_plan_id === p.id)?.id ?? silownia.get(p.id)?.nagranie ?? null), silownia: silownia.get(p.id) })
      ),
      ...((plan ?? []) as Plan[]),
    ].sort((a, b) => a.day.localeCompare(b.day)),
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
