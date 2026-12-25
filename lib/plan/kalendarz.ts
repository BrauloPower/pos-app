import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dniTygodnia, dodajDni } from "@/lib/daty";
import { ocenaZ } from "@/lib/ocena";
import { parsujKroki, skrot } from "@/lib/plan/kroki";
import { brakujacyTss } from "@/lib/plan/obciazenie";
import { ILE_STREF, slupkiPlanu, slupkiWykonania, strefyPlanu, sumaStref, type Slupek, type SumaStref } from "@/lib/plan/strefy-czas";
import { pobierzWskazniki } from "@/lib/wskazniki";
import type { UwagiSesji } from "@/lib/silownia/ocena";
import { wykonaniaSilowe } from "@/lib/silownia/wyniki-serwer";
import type { Notatka } from "@/components/plan/NotatkaPodglad";

// Dane kalendarza trenera dla zakresu tygodni (pobierane także przy przewijaniu).

/** Co zawodnik zrobił i napisał – widoczne pod treningiem bez otwierania raportu. */
export interface Wykonanie {
  id: string | null; // null = siłownia bez nagrania z zegarka (czas i TSS z planu)
  silownia: { serie: number; zPlanu: number | null; nagranie: boolean; uwagi?: UwagiSesji } | null;
  realizacja: number | null;
  interwaly: number | null; // % czasu interwałów w zakresie planu
  tss: number | null;
  czas: number | null;
  rpe: number | null; // 1–10
  odczucie: number | null; // skala intervals.icu: 1 = najlepiej, 5 = najgorzej
  komentarz: string | null;
  ocena: { samopoczucie: number | null; zmeczenie: number | null; komentarz: string | null } | null; // z aplikacji, skala 1–10
  slupki: Slupek[]; // uproszczony wykres z kolorami stref
}

export interface ElementPlanu {
  id: string;
  day: string;
  sport: string;
  name: string;
  description: string | null;
  steps: unknown;
  exercises: unknown;
  motor: boolean; // zaplanował trener motoryczny
  program: string | null; // sesja z programu siłowego (id programu)
  duration_secs: number | null;
  tss_est: number | null;
  wysylka: "niewysłany" | "wysłany" | "zmieniony";
  wykonanie: Wykonanie | "pominięty" | null;
}

export interface InnyWpis {
  id: string;
  day: string;
  rodzaj: "intervals" | "poza-planem";
  name: string;
  sport: string;
  czas: number | null;
  tss: number | null;
  plan: Slupek[]; // wykres planu z intervals.icu
  wykonanie: Wykonanie | null;
}

export interface KomentarzDnia {
  id: string;
  day: string;
  content: string;
  visible: boolean; // zawodnik też go widzi
}

export interface TydzienKalendarza {
  pon: string;
  elementy: ElementPlanu[];
  inne: InnyWpis[];
  zawody: { id: string; name: string; day: string; priority: string | null }[];
  komentarze: KomentarzDnia[];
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
    atl: number | null;
    tsb: number | null; // forma na koniec tygodnia, w niedzielę (CTL − ATL)
    prognoza: boolean;
    obciazenie: number; // TSS wykonany + to, co zostało w planie od dziś
    strefy: SumaStref; // czas w strefach z wykonanych treningów
    strefyPlan: number[]; // to samo z zaplanowanych kroków
  };
}

export async function daneKalendarza(supabase: SupabaseClient, athleteId: string, odPon: string, tygodni: number, dzis: string): Promise<TydzienKalendarza[]> {
  const koniec = dodajDni(odPon, tygodni * 7 - 1);
  // Tygodnie doczytane z przyszłości: do prognozy formy potrzebny jest też plan od dziś do ich początku
  const przed = dodajDni(odPon, -1);
  const luka = odPon > dzis;
  const [widoczny, plan, intervals, akt, zawody, notatki, ctl, ctlStart, planLuki, intervalsLuki, komentarze, silownia] = await Promise.all([
    pobierzWskazniki(),
    supabase
      .from("plan_items")
      .select("id, day, sort, sport, name, description, steps, exercises, motor, duration_secs, tss_est, sent_at, sent_hash, program_sessions(program_id)")
      .eq("athlete_id", athleteId)
      .gte("day", odPon)
      .lte("day", koniec)
      .order("sort"),
    supabase
      .from("planned_workouts")
      .select("id, day, name, sport, moving_time, training_load, workout_doc")
      .eq("athlete_id", athleteId)
      .gte("day", odPon)
      .lte("day", koniec)
      .is("external_id", null),
    supabase
      .from("activities")
      .select("id, day, name, sport, moving_time, training_load, plan_id, app_plan_id, realization_pct, intervals_ok_pct, rpe, feel, description, intervals, ftp, lthr, power_zone_times, hr_zone_times, activity_feedback(feel, fatigue, comment)")
      .eq("athlete_id", athleteId)
      .gte("day", odPon)
      .lte("day", koniec)
      .order("start_local"),
    supabase.from("races").select("id, name, day, priority").eq("athlete_id", athleteId).gte("day", odPon).lte("day", koniec),
    supabase.from("weekly_notes").select("*").eq("athlete_id", athleteId).gte("week_start", odPon).lte("week_start", koniec),
    supabase.from("wellness").select("day, ctl, atl").eq("athlete_id", athleteId).gte("day", przed).lte("day", koniec).not("ctl", "is", null),
    supabase.from("wellness").select("day, ctl, atl").eq("athlete_id", athleteId).lt("day", dzis).not("ctl", "is", null).order("day", { ascending: false }).limit(1),
    luka ? supabase.from("plan_items").select("day, tss_est").eq("athlete_id", athleteId).gte("day", dzis).lte("day", przed) : { data: [] },
    luka ? supabase.from("planned_workouts").select("day, training_load").eq("athlete_id", athleteId).is("external_id", null).gte("day", dzis).lte("day", przed) : { data: [] },
    supabase.from("plan_comments").select("id, day, content, visible").eq("athlete_id", athleteId).gte("day", odPon).lte("day", koniec).order("created_at"),
    wykonaniaSilowe(supabase, { zawodnik: athleteId, od: odPon, do: koniec, zSeriami: true }),
  ]);

  // Treningi ze Stravy przychodzą bez danych – TSS odtwarzamy z ATL
  const surowe = akt.data ?? [];
  const brak = brakujacyTss(
    surowe.map((a) => ({ id: a.id as string, day: a.day as string, tss: a.training_load as number | null })),
    (ctl.data ?? []).map((w) => ({ day: w.day as string, atl: w.atl as number | null })),
    dzis
  );
  const aktywnosci = surowe.map((a) => ({
    ...a,
    training_load: (a.training_load as number | null) ?? brak.treningi.get(a.id as string) ?? null,
    name: (a.name as string | null) ?? (a.sport ? null : "Trening ze Stravy"),
  }));
  const zOceny = (a: { activity_feedback?: unknown }): Wykonanie["ocena"] => {
    const o = ocenaZ(a);
    if (!o) return null;
    const skale = widoczny("feel", "coach");
    return { samopoczucie: skale ? o.feel : null, zmeczenie: skale ? o.fatigue : null, komentarz: widoczny("description", "coach") ? o.comment : null };
  };
  // te same przełączniki widoczności co przy ocenach pozostałych treningów
  const uwagiSesji = (u?: UwagiSesji): UwagiSesji | undefined =>
    u && {
      ...u,
      ocena: { samopoczucie: widoczny("feel", "coach") ? u.ocena.samopoczucie : null, rpe: widoczny("rpe", "coach") ? u.ocena.rpe : null, uwaga: widoczny("description", "coach") ? u.ocena.uwaga : null },
    };
  const wykonanieZ = (a: (typeof aktywnosci)[number]): Wykonanie => ({
    id: a.id as string,
    silownia: null,
    ocena: zOceny(a),
    realizacja: a.realization_pct as number | null,
    interwaly: a.intervals_ok_pct as number | null,
    tss: a.training_load as number | null,
    czas: a.moving_time as number | null,
    rpe: widoczny("rpe", "coach") ? (a.rpe as number | null) : null,
    odczucie: widoczny("feel", "coach") ? (a.feel as number | null) : null,
    komentarz: widoczny("description", "coach") ? ((a.description as string | null)?.trim() || null) : null,
    slupki: slupkiWykonania(a),
  });
  const formaDnia = new Map((ctl.data ?? []).map((w) => [w.day as string, { ctl: w.ctl as number, atl: w.atl as number | null }]));
  // Prognoza formy: od ostatniej znanej wartości, dalej z planowanym TSS (CTL 42 dni, ATL 7 dni)
  let prog: number | null = (ctlStart.data?.[0]?.ctl as number | null) ?? null;
  let progAtl: number | null = (ctlStart.data?.[0]?.atl as number | null) ?? null;
  const tssPlanuDnia = new Map<string, number>();
  for (const p of plan.data ?? []) tssPlanuDnia.set(p.day as string, (tssPlanuDnia.get(p.day as string) ?? 0) + ((p.tss_est as number) ?? 0));
  for (const p of intervals.data ?? []) tssPlanuDnia.set(p.day as string, (tssPlanuDnia.get(p.day as string) ?? 0) + ((p.training_load as number) ?? 0));

  for (const p of planLuki.data ?? []) tssPlanuDnia.set(p.day as string, (tssPlanuDnia.get(p.day as string) ?? 0) + ((p.tss_est as number) ?? 0));
  for (const p of intervalsLuki.data ?? []) tssPlanuDnia.set(p.day as string, (tssPlanuDnia.get(p.day as string) ?? 0) + ((p.training_load as number) ?? 0));
  const dalej = (d: string) => {
    const tss = tssPlanuDnia.get(d) ?? 0;
    if (prog !== null) prog += (tss - prog) / 42;
    if (progAtl !== null) progAtl += (tss - progAtl) / 7;
  };
  if (luka) for (let d = dzis; d <= przed; d = dodajDni(d, 1)) dalej(d);

  const wynik: TydzienKalendarza[] = [];
  for (let t = 0; t < tygodni; t++) {
    const pon = dodajDni(odPon, t * 7);
    const nd = dodajDni(pon, 6);
    const wTyg = (d: string) => d >= pon && d <= nd;

    const elementy: ElementPlanu[] = (plan.data ?? [])
      .filter((p) => wTyg(p.day as string))
      .map((p) => {
        const hash = skrot(p as Parameters<typeof skrot>[0]);
        const sil = silownia.get(p.id as string);
        const wyk = aktywnosci.find((a) => a.app_plan_id === p.id || a.id === sil?.nagranie);
        const serie = sil ? { serie: sil.serie, zPlanu: sil.zPlanu, nagranie: !!wyk, uwagi: uwagiSesji(sil.uwagi) } : null;
        return {
          id: p.id as string,
          day: p.day as string,
          sport: p.sport as string,
          name: p.name as string,
          description: p.description as string | null,
          steps: p.steps,
          exercises: p.exercises,
          motor: p.motor === true,
          program: (p.program_sessions as { program_id?: string } | null)?.program_id ?? null,
          duration_secs: p.duration_secs as number | null,
          tss_est: p.tss_est as number | null,
          wysylka: !p.sent_at ? "niewysłany" : p.sent_hash === hash ? "wysłany" : "zmieniony",
          wykonanie: wyk
            ? { ...wykonanieZ(wyk), silownia: serie }
            : sil
              ? { id: null, silownia: serie, realizacja: null, interwaly: null, tss: sil.tss, czas: sil.czas, rpe: null, odczucie: null, komentarz: null, ocena: null, slupki: [] }
              : (p.day as string) < dzis
              ? "pominięty"
              : null,
        };
      });

    const powiazane = new Set(elementy.map((e) => (e.wykonanie && typeof e.wykonanie === "object" ? (e.wykonanie.id ?? "") : "")));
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
        plan: slupkiPlanu(p.workout_doc),
        wykonanie: wyk ? wykonanieZ(wyk) : null,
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
        plan: [],
        wykonanie: wykonanieZ(a),
      });
    }

    const aktT = aktywnosci.filter((a) => wTyg(a.day as string));
    // siłownia zapisana tylko w aplikacji: czas i TSS z planu
    const bezNagrania = elementy.flatMap((e) => (e.wykonanie && typeof e.wykonanie === "object" && !e.wykonanie.id ? [e.wykonanie] : []));
    const tssWyk = surowe.filter((a) => wTyg(a.day as string)).reduce((s, a) => s + ((a.training_load as number) ?? 0), 0) + [...brak.dni].reduce((s, [d, x]) => s + (wTyg(d) ? x : 0), 0) + bezNagrania.reduce((s, x) => s + (x.tss ?? 0), 0);
    const intT = (intervals.data ?? []).filter((p) => wTyg(p.day as string));
    const doDzis = elementy.filter((e) => e.day <= dzis);
    const real = aktT.map((a) => a.realization_pct as number | null).filter((x): x is number => x !== null);

    // CTL na koniec tygodnia: z intervals.icu dla przeszłości, prognoza dla bieżącego i przyszłych
    let ctlKonca: number | null = null;
    let atlKonca: number | null = null;
    let prognoza = false;
    for (const d of dniTygodnia(pon)) {
      if (d < dzis) {
        const f = formaDnia.get(d);
        if (f) [ctlKonca, atlKonca] = [f.ctl, f.atl];
      } else if (prog !== null) {
        dalej(d);
        [ctlKonca, atlKonca] = [prog, progAtl];
        prognoza = true;
      }
    }

    wynik.push({
      pon,
      elementy,
      inne,
      zawody: (zawody.data ?? []).filter((r) => wTyg(r.day as string)) as TydzienKalendarza["zawody"],
      komentarze: ((komentarze.data ?? []) as KomentarzDnia[]).filter((k) => wTyg(k.day)),
      notatka: ((notatki.data ?? []).find((n) => n.week_start === pon) as Notatka | undefined) ?? null,
      podsumowanie: {
        tssPlan: elementy.reduce((s, e) => s + (e.tss_est ?? 0), 0) + intT.reduce((s, p) => s + ((p.training_load as number) ?? 0), 0),
        tssWyk,
        czasPlan: elementy.reduce((s, e) => s + (e.duration_secs ?? 0), 0) + intT.reduce((s, p) => s + ((p.moving_time as number) ?? 0), 0),
        czasWyk: aktT.reduce((s, a) => s + ((a.moving_time as number) ?? 0), 0) + bezNagrania.reduce((s, x) => s + (x.czas ?? 0), 0),
        wykonane: doDzis.filter((e) => e.wykonanie && typeof e.wykonanie === "object").length,
        doWykonania: doDzis.length,
        realizacja: real.length ? real.reduce((s, x) => s + x, 0) / real.length : null,
        ctl: ctlKonca,
        atl: atlKonca,
        tsb: ctlKonca !== null && atlKonca !== null ? ctlKonca - atlKonca : null,
        prognoza,
        obciazenie:
          tssWyk +
          elementy.filter((e) => e.day >= dzis && !e.wykonanie).reduce((s, e) => s + (e.tss_est ?? 0), 0) +
          inne.filter((x) => x.day >= dzis && !x.wykonanie).reduce((s, x) => s + (x.tss ?? 0), 0),
        strefy: sumaStref(aktT),
        strefyPlan: [...elementy.map((e) => strefyPlanu(parsujKroki(e.steps), e.sport)), ...inne.map((x) => x.plan.reduce((w, [sek, , z]) => ((w[z - 1] += sek), w), new Array<number>(ILE_STREF).fill(0)))].reduce(
          (w, s) => w.map((x, i) => x + s[i]),
          new Array<number>(ILE_STREF).fill(0)
        ),
      },
    });
  }
  return wynik;
}
