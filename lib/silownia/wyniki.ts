// Wyniki treningów siłowych u trenerów: co z planu jest zrobione i jakie były serie.
import { rodzajSportu } from "@/lib/format-sport";
import { czyNaglowek, parsujCwiczenia } from "@/lib/plan/cwiczenia";
import type { OcenaSesji, OdpowiedzWpisu, UwagiSesji } from "./ocena";
import { liczba, type Jednostka } from "./programy";
import { kluczSesji } from "./trening";

export type StatusSesji = "w_trakcie" | "zakonczony" | "pominiety";
/** Wpis zawodnika do jednej sesji. */
export interface StanSesji {
  status: StatusSesji;
  /** liczba wpisanych serii */
  serie: number;
  /** dzień, w którym zawodnik ćwiczył */
  dzien: string;
  ocena?: OcenaSesji;
  uwagi?: UwagiSesji;
}
export interface SesjaZPlanu {
  id: string;
  athlete_id: string;
  day: string;
  duration_secs: number | null;
  tss_est: number | null;
  program_session_id: string;
  program_week: number;
  exercises?: unknown;
}
export interface Nagranie {
  id: string;
  athlete_id: string;
  day: string;
  sport: string | null;
  moving_time: number | null;
  training_load: number | null;
  plan_id: string | null;
  app_plan_id: string | null;
}
export interface WykonanieSilowe {
  plan: string;
  athlete_id: string;
  day: string;
  /** trening z zegarka; bez niego czas i TSS pochodzą z planu */
  nagranie: string | null;
  czas: number | null;
  tss: number | null;
  serie: number;
  /** serie w planie, bez rozgrzewki */
  zPlanu: number | null;
  uwagi?: UwagiSesji;
}

/** Zakończona przez zawodnika albo zaczęta w minionym dniu i niezamknięta. */
export const sesjaZrobiona = (s: StanSesji | undefined, day: string, dzis: string): boolean => !!s && (s.status === "zakonczony" || (s.status === "w_trakcie" && s.serie > 0 && day < dzis));

export function serieWPlanie(exercises: unknown): number | null {
  const n = parsujCwiczenia(exercises)
    .filter((c) => !czyNaglowek(c) && c.nr !== "•")
    .reduce((s, c) => s + (Number(c.serie) || 0), 0);
  return n || null;
}

/**
 * Zrobione sesje z planu. Nagranie z zegarka bez połączenia z planem też się liczy, jeśli to siłownia
 * z tego samego dnia – inaczej trening byłby policzony dwa razy.
 */
export function wykonaneSesje(plan: SesjaZPlanu[], stany: Map<string, StanSesji>, nagrania: Nagranie[], dzis: string): Map<string, WykonanieSilowe> {
  const wynik = new Map<string, WykonanieSilowe>();
  const uzyte = new Set<string>();
  for (const p of [...plan].sort((a, b) => a.day.localeCompare(b.day))) {
    const s = stany.get(kluczSesji(p.program_session_id, p.program_week));
    if (!s || !sesjaZrobiona(s, p.day, dzis)) continue;
    const wolne = nagrania.filter((n) => n.athlete_id === p.athlete_id && !n.app_plan_id && !n.plan_id && !uzyte.has(n.id) && rodzajSportu(n.sport) === "silownia");
    const n = nagrania.find((x) => x.app_plan_id === p.id) ?? wolne.find((x) => x.day === s.dzien) ?? wolne.find((x) => x.day === p.day);
    if (n) uzyte.add(n.id);
    wynik.set(p.id, {
      plan: p.id,
      athlete_id: p.athlete_id,
      day: p.day,
      nagranie: n?.id ?? null,
      czas: n ? n.moving_time : p.duration_secs,
      tss: n ? n.training_load : p.tss_est,
      serie: s.serie,
      zPlanu: serieWPlanie(p.exercises),
      uwagi: s.uwagi,
    });
  }
  return wynik;
}

/** Dolicza do obciążenia dni sesje bez nagrania z zegarka. */
export function doliczSesje<T extends { athlete_id: string; day: string; actual_load: number | null; actual_secs?: number | null; sessions: number }>(obc: T[], sesje: Iterable<WykonanieSilowe>): T[] {
  const w = obc.map((o) => ({ ...o }));
  for (const s of sesje) {
    // dzień z sesją w planie zawsze ma swój wiersz
    const o = s.nagranie ? undefined : w.find((x) => x.athlete_id === s.athlete_id && x.day === s.day);
    if (!o) continue;
    o.actual_load = Number(o.actual_load ?? 0) + (s.tss ?? 0);
    if (o.actual_secs !== undefined) o.actual_secs = Number(o.actual_secs ?? 0) + (s.czas ?? 0);
    o.sessions = Number(o.sessions) + 1;
  }
  return w;
}

/* ------------------------------ Wyniki obok programu ------------------------------ */

export interface SeriaWyniku {
  cw: string;
  nr: number;
  ciezar: number | null;
  ile: number | null;
  unit: Jednostka;
}
export interface WynikTreningu {
  id: string;
  sesja: string;
  tydzien: number;
  dzien: string;
  status: StatusSesji;
  ocena: OcenaSesji;
  odpowiedzi: OdpowiedzWpisu[];
  czeka: boolean;
  /** wiersz programu (aktualna wersja) → serie; w kolejności z planu */
  pozycje: { wiersz: string; cw: string; serie: SeriaWyniku[] }[];
}
export interface WynikiProgramu {
  treningi: WynikTreningu[];
  /** ćwiczenie → ostatni wynik zawodnika, także z innych programów */
  ostatnio: Record<string, { dzien: string; serie: SeriaWyniku[] }>;
}

const SKROT: Record<Jednostka, string> = { reps: "", seconds: " s", meters: " m" };
/** „60 kg × 8, 8, 7”, a przy różnych ciężarach „60 kg × 8, 8 · 55 kg × 10”. */
export function skrotSerii(serie: Pick<SeriaWyniku, "ciezar" | "ile" | "unit">[], kg = " kg"): string {
  const grupy: { ciezar: number | null; ile: string[] }[] = [];
  for (const s of serie) {
    const ile = s.ile === null ? "–" : liczba(s.ile) + SKROT[s.unit];
    const g = grupy.at(-1);
    if (g && g.ciezar === s.ciezar) g.ile.push(ile);
    else grupy.push({ ciezar: s.ciezar, ile: [ile] });
  }
  return grupy.map((g) => (g.ciezar === null ? "" : `${liczba(g.ciezar)}${kg} × `) + g.ile.join(", ")).join(" · ");
}
/** Id każdej starszej wersji wiersza → id wersji aktualnej (najnowszej w łańcuchu). */
export function aktualneWersje(wiersze: { id: string; replaces_id: string | null }[]): Map<string, string> {
  const nowsza = new Map(wiersze.filter((w) => w.replaces_id).map((w) => [w.replaces_id!, w.id]));
  return new Map(
    wiersze.map(({ id }) => {
      let x = id;
      for (let i = 0; i < 100 && nowsza.has(x); i++) x = nowsza.get(x)!;
      return [id, x];
    })
  );
}
