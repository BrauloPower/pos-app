import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dodajDni, dzisiaj, poniedzialek, STREFA } from "@/lib/daty";
import { SKALA_WELLNESS } from "@/lib/format-sport";

// Sprawdza progi alertów dla zawodnika i zapisuje nowe alerty.
// Każdy alert ma dedupe_key – raz zamknięty przez trenera nie wraca.

type Regula = { key: string; enabled: boolean; threshold: number | null };
type Alert = {
  athlete_id: string;
  rule_key: string;
  day: string;
  activity_id?: string | null;
  title: string;
  detail: string;
  severity: "info" | "warn";
  dedupe_key: string;
};

const DNI_ALERTOW = 7; // alerty tylko z ostatniego tygodnia (bez zalewu po pierwszym pobraniu)
const zaokr = (x: number, m = 0) => Math.round(x * 10 ** m) / 10 ** m;
const sred = (t: (number | null | undefined)[]) => {
  const ok = t.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
};

export async function sprawdzAlerty(admin: SupabaseClient, athleteId: string): Promise<number> {
  const dzis = dzisiaj();
  const od = dodajDni(dzis, -DNI_ALERTOW + 1);
  const od28 = dodajDni(dzis, -35);

  const [{ data: reg }, { data: akt }, { data: well }, { data: plan }, { data: planApp }] = await Promise.all([
    admin.from("alert_rules").select("key, enabled, threshold"),
    admin
      .from("activities")
      .select("id, day, sport, name, training_load, moving_time, rpe, decoupling, intensity, interval_results, plan_id, app_plan_id")
      .eq("athlete_id", athleteId)
      .gte("day", od28)
      .order("day"),
    admin.from("wellness").select("*").eq("athlete_id", athleteId).gte("day", od28).order("day"),
    admin.from("planned_workouts").select("id, day, name, training_load, moving_time").eq("athlete_id", athleteId).gte("day", od28),
    admin.from("plan_items").select("id, tss_est, duration_secs").eq("athlete_id", athleteId).gte("day", od28),
  ]);

  const r = new Map(((reg ?? []) as Regula[]).filter((x) => x.enabled).map((x) => [x.key, x.threshold]));
  const prog = (k: string) => (r.has(k) ? r.get(k) ?? null : undefined);
  const alerty: Alert[] = [];
  const planPoId = new Map((plan ?? []).map((p) => [p.id as string, p]));
  // Plan z aplikacji ma pierwszeństwo (TSS i czas z kroków treningu)
  const planAppPoId = new Map(
    (planApp ?? []).map((p) => [p.id as string, { training_load: p.tss_est as number | null, moving_time: p.duration_secs as number | null }])
  );

  type Akt = {
    id: string;
    day: string;
    sport: string | null;
    name: string | null;
    training_load: number | null;
    moving_time: number | null;
    rpe: number | null;
    decoupling: number | null;
    interval_results: { n: number; w_zakresie_pct: number | null; roboczy: boolean }[] | null;
    plan_id: string | null;
    app_plan_id: string | null;
  };
  const aktywnosci = (akt ?? []) as Akt[];

  for (const a of aktywnosci.filter((x) => x.day >= od)) {
    const nazwa = a.name ?? a.sport ?? "Trening";

    // Realizacja interwałów
    const pInt = prog("interval_realization");
    if (pInt !== undefined && pInt !== null && a.interval_results) {
      const slabe = a.interval_results.filter((i) => i.roboczy && i.w_zakresie_pct !== null && i.w_zakresie_pct < pInt);
      if (slabe.length) {
        const najgorszy = slabe.reduce((m, i) => (i.w_zakresie_pct! < m.w_zakresie_pct! ? i : m));
        alerty.push({
          athlete_id: athleteId,
          rule_key: "interval_realization",
          day: a.day,
          activity_id: a.id,
          title: `Interwały poniżej ${pInt}% w zakresie`,
          detail: `${nazwa}: ${slabe.length} interwał(y) poza zakresem, najsłabszy nr ${najgorszy.n} – ${zaokr(najgorszy.w_zakresie_pct!)}% czasu w zakresie`,
          severity: "warn",
          dedupe_key: `int:${a.id}`,
        });
      }
    }

    // Plan vs wykonanie
    const pPlan = prog("plan_deviation");
    const pl = (a.app_plan_id ? planAppPoId.get(a.app_plan_id) : null) ?? (a.plan_id ? planPoId.get(a.plan_id) : null);
    if (pPlan !== undefined && pPlan !== null && pl) {
      const roz: string[] = [];
      if (pl.training_load && a.training_load) {
        const d = ((a.training_load - pl.training_load) / pl.training_load) * 100;
        if (Math.abs(d) > pPlan) roz.push(`TSS ${zaokr(a.training_load)} vs plan ${zaokr(pl.training_load)} (${d > 0 ? "+" : ""}${zaokr(d)}%)`);
      }
      if (pl.moving_time && a.moving_time) {
        const d = ((a.moving_time - pl.moving_time) / pl.moving_time) * 100;
        if (Math.abs(d) > pPlan) roz.push(`czas ${d > 0 ? "+" : ""}${zaokr(d)}% względem planu`);
      }
      if (roz.length) {
        alerty.push({
          athlete_id: athleteId,
          rule_key: "plan_deviation",
          day: a.day,
          activity_id: a.id,
          title: `Odchylenie od planu > ${pPlan}%`,
          detail: `${nazwa}: ${roz.join(", ")}`,
          severity: "warn",
          dedupe_key: `plan:${a.id}`,
        });
      }
    }

    // RPE
    const pRpe = prog("rpe");
    if (pRpe !== undefined && pRpe !== null && a.rpe !== null && a.rpe >= pRpe) {
      alerty.push({
        athlete_id: athleteId,
        rule_key: "rpe",
        day: a.day,
        activity_id: a.id,
        title: `RPE ${a.rpe}/10`,
        detail: `${nazwa} oceniony jako bardzo ciężki`,
        severity: "warn",
        dedupe_key: `rpe:${a.id}`,
      });
    }

    // Decoupling względem normy (średnia z 28 dni, ten sam sport)
    const pDec = prog("decoupling");
    if (pDec !== undefined && pDec !== null && a.decoupling !== null) {
      const wczesniej = aktywnosci.filter((x) => x.sport === a.sport && x.day < a.day && x.decoupling !== null).map((x) => x.decoupling);
      const norma = wczesniej.length >= 4 ? sred(wczesniej) : null;
      if (norma !== null && norma > 0 && a.decoupling > norma * (1 + pDec / 100) && a.decoupling > 5) {
        alerty.push({
          athlete_id: athleteId,
          rule_key: "decoupling",
          day: a.day,
          activity_id: a.id,
          title: "Decoupling ponad normę",
          detail: `${nazwa}: ${zaokr(a.decoupling, 1)}% (norma ${zaokr(norma, 1)}%)`,
          severity: "info",
          dedupe_key: `dec:${a.id}`,
        });
      }
    }
  }

  // Wellness
  type W = Record<string, number | string | null> & { day: string };
  const wellness = (well ?? []) as W[];
  for (const w of wellness.filter((x) => x.day >= od)) {
    const poprzednie = wellness.filter((x) => x.day < w.day && x.day >= dodajDni(w.day, -28));
    const num = (k: string) => (typeof w[k] === "number" ? (w[k] as number) : null);

    const pHrv = prog("hrv_dev");
    const hrv = num("hrv");
    const hrvSr = sred(poprzednie.map((x) => x.hrv as number | null));
    if (pHrv !== undefined && pHrv !== null && hrv !== null && hrvSr && poprzednie.filter((x) => x.hrv !== null).length >= 7) {
      const d = ((hrv - hrvSr) / hrvSr) * 100;
      if (d < -pHrv) {
        alerty.push({
          athlete_id: athleteId,
          rule_key: "hrv_dev",
          day: w.day,
          title: `HRV ${zaokr(d)}% vs średnia 28 dni`,
          detail: `HRV ${zaokr(hrv)} ms, średnia ${zaokr(hrvSr)} ms`,
          severity: "warn",
          dedupe_key: `hrv:${athleteId}:${w.day}`,
        });
      }
    }

    const pWaga = prog("weight_dev");
    const waga = num("weight");
    const wagaSr = sred(poprzednie.map((x) => x.weight as number | null));
    if (pWaga !== undefined && pWaga !== null && waga !== null && wagaSr && poprzednie.filter((x) => x.weight !== null).length >= 5) {
      const d = ((waga - wagaSr) / wagaSr) * 100;
      if (Math.abs(d) > pWaga) {
        alerty.push({
          athlete_id: athleteId,
          rule_key: "weight_dev",
          day: w.day,
          title: `Waga ${d > 0 ? "+" : ""}${zaokr(d, 1)}% vs średnia 28 dni`,
          detail: `${zaokr(waga, 1)} kg, średnia ${zaokr(wagaSr, 1)} kg`,
          severity: "info",
          dedupe_key: `waga:${athleteId}:${w.day}`,
        });
      }
    }

    const pSen = prog("sleep");
    const sen = num("sleep_secs");
    if (pSen !== undefined && pSen !== null && sen !== null && sen > 0 && sen / 3600 < pSen) {
      const h = Math.floor(sen / 3600);
      const m = Math.round((sen % 3600) / 60);
      alerty.push({
        athlete_id: athleteId,
        rule_key: "sleep",
        day: w.day,
        title: `Sen < ${pSen} h`,
        detail: `${h}:${String(m).padStart(2, "0")} h snu`,
        severity: "info",
        dedupe_key: `sen:${athleteId}:${w.day}`,
      });
    }

    const pSub = prog("wellness_subjective");
    if (pSub !== undefined && pSub !== null) {
      const zle: string[] = [];
      const opis = (k: string, nazwa: string) => {
        const v = num(k);
        if (v !== null && v >= pSub) zle.push(`${nazwa}: ${SKALA_WELLNESS[k]?.[v] ?? v}`);
      };
      opis("sleep_quality", "jakość snu");
      opis("fatigue", "zmęczenie");
      opis("soreness", "bolesność mięśni");
      if (zle.length) {
        alerty.push({
          athlete_id: athleteId,
          rule_key: "wellness_subjective",
          day: w.day,
          title: "Samopoczucie",
          detail: zle.join(", "),
          severity: "info",
          dedupe_key: `sub:${athleteId}:${w.day}`,
        });
      }
    }

    // Obciążenie: ATL wyraźnie ponad średnią 28 dni, CTL wyraźnie poniżej
    const pLoad = prog("load_dev");
    if (pLoad !== undefined && pLoad !== null && w.day === wellness[wellness.length - 1]?.day) {
      const atl = num("atl");
      const ctl = num("ctl");
      const atlSr = sred(poprzednie.map((x) => x.atl as number | null));
      const ctlSr = sred(poprzednie.map((x) => x.ctl as number | null));
      if (atl !== null && atlSr && atl > atlSr * (1 + pLoad / 100) && poprzednie.length >= 14) {
        alerty.push({
          athlete_id: athleteId,
          rule_key: "load_dev",
          day: w.day,
          title: `Zmęczenie (ATL) +${zaokr(((atl - atlSr) / atlSr) * 100)}%`,
          detail: `ATL ${zaokr(atl)} vs średnia 28 dni ${zaokr(atlSr)}`,
          severity: "info",
          dedupe_key: `atl:${athleteId}:${w.day}`,
        });
      }
      if (ctl !== null && ctlSr && ctl < ctlSr * (1 - pLoad / 100) && poprzednie.length >= 14) {
        alerty.push({
          athlete_id: athleteId,
          rule_key: "load_dev",
          day: w.day,
          title: `Fitness (CTL) ${zaokr(((ctl - ctlSr) / ctlSr) * 100)}%`,
          detail: `CTL ${zaokr(ctl)} vs średnia 28 dni ${zaokr(ctlSr)}`,
          severity: "info",
          dedupe_key: `ctl:${athleteId}:${w.day}`,
        });
      }
    }
  }

  if (!alerty.length) return 0;
  const { data } = await admin.from("alerts").upsert(alerty, { onConflict: "dedupe_key", ignoreDuplicates: true }).select("id");
  return data?.length ?? 0;
}

/**
 * Alert „brak notatki tygodniowej” – od poniedziałku za poprzedni tydzień,
 * dla aktywnych zawodników, którzy korzystali z aplikacji przed końcem tamtego tygodnia.
 */
export async function alertyNotatek(admin: SupabaseClient): Promise<number> {
  const { data: regula } = await admin.from("alert_rules").select("enabled").eq("key", "weekly_note_missing").maybeSingle();
  if (!regula?.enabled) return 0;
  const tydzien = dodajDni(poniedzialek(dzisiaj()), -7);
  const niedziela = dodajDni(tydzien, 6);
  const [{ data: zawodnicy }, { data: notatki }] = await Promise.all([
    admin.from("profiles").select("id, onboarded_at").eq("role", "athlete").eq("is_active", true).not("onboarded_at", "is", null),
    admin.from("weekly_notes").select("athlete_id").eq("week_start", tydzien),
  ]);
  const sa = new Set((notatki ?? []).map((n) => n.athlete_id as string));
  const dzienStartu = (t: string) => new Intl.DateTimeFormat("en-CA", { timeZone: STREFA }).format(new Date(t));
  const alerty: Alert[] = (zawodnicy ?? [])
    .filter((z) => !sa.has(z.id as string) && dzienStartu(z.onboarded_at as string) < niedziela)
    .map((z) => ({
      athlete_id: z.id as string,
      rule_key: "weekly_note_missing",
      day: dodajDni(niedziela, 1),
      title: "Brak notatki tygodniowej",
      detail: `Zawodnik nie wypełnił notatki za tydzień od ${tydzien}.`,
      severity: "info" as const,
      dedupe_key: `note:${z.id}:${tydzien}`,
    }));
  if (!alerty.length) return 0;
  const { data } = await admin.from("alerts").upsert(alerty, { onConflict: "dedupe_key", ignoreDuplicates: true }).select("id");
  const nowe = data?.length ?? 0;
  if (nowe) {
    const { powiadom, trenerzyGlowni } = await import("@/lib/push");
    await powiadom(await trenerzyGlowni(), "alerty", {
      title: "Brak notatek tygodniowych",
      body: `${nowe} ${nowe === 1 ? "zawodnik nie wypełnił" : "zawodników nie wypełniło"} notatki za poprzedni tydzień.`,
      url: "/trener",
      tag: `notatki-${tydzien}`,
    });
  }
  return nowe;
}
