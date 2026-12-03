import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dniTygodnia, dodajDni } from "@/lib/daty";
import { skrot } from "@/lib/plan/kroki";
import type { Notatka } from "@/components/plan/NotatkaPodglad";

// Dane kalendarza trenera dla zakresu tygodni (pobierane także przy przewijaniu).

export interface ElementPlanu {
  id: string;
  day: string;
  sport: string;
  name: string;
  description: string | null;
  steps: unknown;
  duration_secs: number | null;
  tss_est: number | null;
  wysylka: "niewysłany" | "wysłany" | "zmieniony";
  wykonanie: { id: string; realizacja: number | null; tss: number | null; czas: number | null } | "pominięty" | null;
}

export interface InnyWpis {
  id: string;
  day: string;
  rodzaj: "intervals" | "poza-planem";
  name: string;
  sport: string;
  czas: number | null;
  tss: number | null;
  realizacja: number | null; // -1 = wykonany bez policzonej realizacji
  aktywnosc?: string;
}

export interface TydzienKalendarza {
  pon: string;
  elementy: ElementPlanu[];
  inne: InnyWpis[];
  zawody: { id: string; name: string; day: string; priority: string | null }[];
  notatka: Notatka | null;
  podsumowanie: {
    tssPlan: number;
    tssWyk: number;
    czasPlan: number;
    czasWyk: number;
    wykonane: number;
    doWykonania: number;
    realizacja: number | null;
    ctl: number | null;
    ctlPrognoza: boolean;
  };
}

export async function daneKalendarza(supabase: SupabaseClient, athleteId: string, odPon: string, tygodni: number, dzis: string): Promise<TydzienKalendarza[]> {
  const koniec = dodajDni(odPon, tygodni * 7 - 1);
  const [plan, intervals, akt, zawody, notatki, ctl, ctlStart] = await Promise.all([
    supabase
      .from("plan_items")
      .select("id, day, sort, sport, name, description, steps, duration_secs, tss_est, sent_at, sent_hash")
      .eq("athlete_id", athleteId)
      .gte("day", odPon)
      .lte("day", koniec)
      .order("sort"),
    supabase
      .from("planned_workouts")
      .select("id, day, name, sport, moving_time, training_load")
      .eq("athlete_id", athleteId)
      .gte("day", odPon)
      .lte("day", koniec)
      .is("external_id", null),
    supabase
      .from("activities")
      .select("id, day, name, sport, moving_time, training_load, plan_id, app_plan_id, realization_pct")
      .eq("athlete_id", athleteId)
      .gte("day", odPon)
      .lte("day", koniec)
      .order("start_local"),
    supabase.from("races").select("id, name, day, priority").eq("athlete_id", athleteId).gte("day", odPon).lte("day", koniec),
    supabase.from("weekly_notes").select("*").eq("athlete_id", athleteId).gte("week_start", odPon).lte("week_start", koniec),
    supabase.from("wellness").select("day, ctl").eq("athlete_id", athleteId).gte("day", odPon).lte("day", koniec).not("ctl", "is", null),
    supabase.from("wellness").select("day, ctl").eq("athlete_id", athleteId).lt("day", dzis).not("ctl", "is", null).order("day", { ascending: false }).limit(1),
  ]);

  const aktywnosci = akt.data ?? [];
  const ctlDnia = new Map((ctl.data ?? []).map((w) => [w.day as string, w.ctl as number]));
  // Prognoza CTL: od ostatniej znanej wartości, dalej z planowanym TSS
  let prog: number | null = (ctlStart.data?.[0]?.ctl as number | null) ?? null;
  const tssPlanuDnia = new Map<string, number>();
  for (const p of plan.data ?? []) tssPlanuDnia.set(p.day as string, (tssPlanuDnia.get(p.day as string) ?? 0) + ((p.tss_est as number) ?? 0));
  for (const p of intervals.data ?? []) tssPlanuDnia.set(p.day as string, (tssPlanuDnia.get(p.day as string) ?? 0) + ((p.training_load as number) ?? 0));

  const wynik: TydzienKalendarza[] = [];
  for (let t = 0; t < tygodni; t++) {
    const pon = dodajDni(odPon, t * 7);
    const nd = dodajDni(pon, 6);
    const wTyg = (d: string) => d >= pon && d <= nd;

    const elementy: ElementPlanu[] = (plan.data ?? [])
      .filter((p) => wTyg(p.day as string))
      .map((p) => {
        const hash = skrot(p as { day: string; sport: string; name: string; description: string | null; steps: unknown });
        const wyk = aktywnosci.find((a) => a.app_plan_id === p.id);
        return {
          id: p.id as string,
          day: p.day as string,
          sport: p.sport as string,
          name: p.name as string,
          description: p.description as string | null,
          steps: p.steps,
          duration_secs: p.duration_secs as number | null,
          tss_est: p.tss_est as number | null,
          wysylka: !p.sent_at ? "niewysłany" : p.sent_hash === hash ? "wysłany" : "zmieniony",
          wykonanie: wyk
            ? {
                id: wyk.id as string,
                realizacja: wyk.realization_pct as number | null,
                tss: wyk.training_load as number | null,
                czas: wyk.moving_time as number | null,
              }
            : (p.day as string) < dzis
              ? "pominięty"
              : null,
        };
      });

    const powiazane = new Set(elementy.map((e) => (e.wykonanie && typeof e.wykonanie === "object" ? e.wykonanie.id : "")));
    const inne: InnyWpis[] = [];
    for (const p of (intervals.data ?? []).filter((x) => wTyg(x.day as string))) {
      const wyk = aktywnosci.find((a) => a.plan_id === p.id);
      if (wyk) powiazane.add(wyk.id as string);
      inne.push({
        id: `i-${p.id}`,
        day: p.day as string,
        rodzaj: "intervals",
        name: (p.name as string | null) ?? "Trening",
        sport: p.sport as string,
        czas: p.moving_time as number | null,
        tss: p.training_load as number | null,
        realizacja: wyk ? ((wyk.realization_pct as number | null) ?? -1) : null,
      });
    }
    for (const a of aktywnosci.filter((x) => wTyg(x.day as string))) {
      if (powiazane.has(a.id as string)) continue;
      inne.push({
        id: `a-${a.id}`,
        day: a.day as string,
        rodzaj: "poza-planem",
        name: (a.name as string | null) ?? "Trening",
        sport: a.sport as string,
        czas: a.moving_time as number | null,
        tss: a.training_load as number | null,
        realizacja: null,
        aktywnosc: a.id as string,
      });
    }

    const aktT = aktywnosci.filter((a) => wTyg(a.day as string));
    const intT = (intervals.data ?? []).filter((p) => wTyg(p.day as string));
    const doDzis = elementy.filter((e) => e.day <= dzis);
    const real = aktT.map((a) => a.realization_pct as number | null).filter((x): x is number => x !== null);

    // CTL na koniec tygodnia: z intervals.icu dla przeszłości, prognoza dla bieżącego i przyszłych
    let ctlKonca: number | null = null;
    let prognoza = false;
    for (const d of dniTygodnia(pon)) {
      if (d < dzis) {
        if (ctlDnia.has(d)) ctlKonca = ctlDnia.get(d)!;
      } else if (prog !== null) {
        prog = prog + ((tssPlanuDnia.get(d) ?? 0) - prog) / 42;
        ctlKonca = prog;
        prognoza = true;
      }
    }

    wynik.push({
      pon,
      elementy,
      inne,
      zawody: (zawody.data ?? []).filter((r) => wTyg(r.day as string)) as TydzienKalendarza["zawody"],
      notatka: ((notatki.data ?? []).find((n) => n.week_start === pon) as Notatka | undefined) ?? null,
      podsumowanie: {
        tssPlan: elementy.reduce((s, e) => s + (e.tss_est ?? 0), 0) + intT.reduce((s, p) => s + ((p.training_load as number) ?? 0), 0),
        tssWyk: aktT.reduce((s, a) => s + ((a.training_load as number) ?? 0), 0),
        czasPlan: elementy.reduce((s, e) => s + (e.duration_secs ?? 0), 0) + intT.reduce((s, p) => s + ((p.moving_time as number) ?? 0), 0),
        czasWyk: aktT.reduce((s, a) => s + ((a.moving_time as number) ?? 0), 0),
        wykonane: doDzis.filter((e) => e.wykonanie && typeof e.wykonanie === "object").length,
        doWykonania: doDzis.length,
        realizacja: real.length ? real.reduce((s, x) => s + x, 0) / real.length : null,
        ctl: ctlKonca,
        ctlPrognoza: prognoza,
      },
    });
  }
  return wynik;
}
