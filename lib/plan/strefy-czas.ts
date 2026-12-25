import { rodzajSportu } from "@/lib/format-sport";
import { krokiPlanu, type KrokPlanu } from "@/lib/intervals/analiza";
import { odcinki, strefa, type Element } from "./kroki";

// Czas w strefach 1–7, ocena wykonania i uproszczony wykres zrobionego treningu.

type Json = Record<string, unknown>;
export const ILE_STREF = 7;

export interface DaneStref {
  sport: string | null;
  power_zone_times?: unknown;
  hr_zone_times?: unknown;
}

const puste = () => new Array<number>(ILE_STREF).fill(0);
const suma = (t: number[]) => t.reduce((a, b) => a + b, 0);
const liczba = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : typeof x === "string" && x.trim() && Number.isFinite(Number(x)) ? Number(x) : null);

/** Sekundy w strefach 1–7 z pola intervals.icu. „SS” (sweet spot) nakłada się na inne strefy, więc go pomijamy. */
export function sekundyStref(v: unknown): number[] {
  const w = puste();
  if (!Array.isArray(v)) return w;
  v.forEach((x, i) => {
    const obiekt = typeof x === "object" && x !== null ? (x as Json) : null;
    const nr = obiekt ? Number(/^Z(\d+)$/.exec(String(obiekt.id ?? ""))?.[1] ?? 0) : i + 1;
    const s = liczba(obiekt ? obiekt.secs : x) ?? 0;
    if (nr >= 1 && s > 0) w[Math.min(nr, ILE_STREF) - 1] += s;
  });
  return w;
}

/** Strefy treningu: z mocy, a bez niej z tętna. Null = brak danych (np. trening ze Stravy). */
export function strefyTreningu(a: DaneStref): { sekundy: number[]; zrodlo: "moc" | "tetno" } | null {
  const moc = sekundyStref(a.power_zone_times);
  if (suma(moc) > 0) return { sekundy: moc, zrodlo: "moc" };
  const tetno = sekundyStref(a.hr_zone_times);
  return suma(tetno) > 0 ? { sekundy: tetno, zrodlo: "tetno" } : null;
}

export interface SumaStref {
  sekundy: number[]; // strefy 1–7
  zTetna: number; // ile z tego czasu policzono z tętna
  bezDanych: number; // treningi bez danych o strefach
}

/** Czas w strefach z wielu treningów. Siłownia się nie liczy: jej tętno zawyżałoby strefę 1. */
export function sumaStref(treningi: DaneStref[]): SumaStref {
  const w: SumaStref = { sekundy: puste(), zTetna: 0, bezDanych: 0 };
  for (const a of treningi) {
    if (rodzajSportu(a.sport) === "silownia") continue;
    const s = strefyTreningu(a);
    if (!s) {
      w.bezDanych++;
      continue;
    }
    s.sekundy.forEach((x, i) => (w.sekundy[i] += x));
    if (s.zrodlo === "tetno") w.zTetna += suma(s.sekundy);
  }
  return w;
}

/** Udział stref w procentach. */
export function procentyStref(sekundy: number[]): number[] {
  const s = suma(sekundy);
  return sekundy.map((x) => (s ? (x / s) * 100 : 0));
}

/** Zaplanowany czas w strefach z kroków treningu. */
export function strefyPlanu(kroki: Element[], sport?: string): number[] {
  const w = puste();
  for (const o of odcinki(kroki, sport)) w[strefa(o.srodek, o.rodzaj) - 1] += o.dlugosc;
  return w;
}

/* ------------------------------ Ocena wykonania ------------------------------ */

export type StanWykonania = "zielony" | "pomaranczowy" | "czerwony" | "niebieski";

/**
 * Kolor okienka: czas wykonany względem planu. ±15% zielony, poniżej 30% czerwony, reszta pomarańczowa.
 * Bez czasu w planie albo w treningu porównujemy TSS; gdy nie ma czego porównać – niebieski (zrobiony, bez oceny).
 */
export function ocenaWykonania(plan: { czas: number | null; tss: number | null }, wyk: { czas: number | null; tss: number | null; silownia?: { serie: number; zPlanu: number | null; nagranie: boolean } | null }): { stan: StanWykonania; procent: number | null; wg: "czas" | "TSS" | "serie" | null } {
  // Siłownia bez nagrania z zegarka: czas i TSS są z planu, więc liczą się zrobione serie
  if (wyk.silownia && !wyk.silownia.nagranie) {
    const { serie, zPlanu } = wyk.silownia;
    if (!zPlanu) return { stan: "zielony", procent: null, wg: null };
    const procent = Math.min(100, Math.round((serie / zPlanu) * 100));
    return { stan: procent >= 85 ? "zielony" : procent < 30 ? "czerwony" : "pomaranczowy", procent, wg: "serie" };
  }
  const [p, w, wg] = plan.czas && wyk.czas ? ([plan.czas, wyk.czas, "czas"] as const) : plan.tss && wyk.tss ? ([plan.tss, wyk.tss, "TSS"] as const) : ([0, 0, null] as const);
  if (!wg) return { stan: "niebieski", procent: null, wg: null };
  const procent = Math.round((w / p) * 100);
  return { stan: procent >= 85 && procent <= 115 ? "zielony" : procent < 30 ? "czerwony" : "pomaranczowy", procent, wg };
}

/* ------------------------------ Uproszczony wykres ------------------------------ */

/** [sekundy, % progu, strefa 1–7] */
export type Slupek = [number, number, number];
const WYSOKOSC_STREFY = [45, 65, 83, 98, 113, 135, 160];
const MAKS_SLUPKOW = 60;

/** Sąsiednie słupki łączymy, żeby wykres był czytelny na małej karcie. */
function uprosc(s: Slupek[]): Slupek[] {
  const w = s.map((x) => [...x] as Slupek);
  const calosc = suma(w.map((x) => x[0]));
  const polacz = (i: number) => {
    const j = i === 0 ? 1 : i === w.length - 1 ? i - 1 : w[i - 1][0] <= w[i + 1][0] ? i - 1 : i + 1;
    const [a, b] = [w[i], w[j]];
    const czas = a[0] + b[0];
    w[j] = [czas, Math.round((a[0] * a[1] + b[0] * b[1]) / czas), (a[0] > b[0] ? a : b)[2]];
    w.splice(i, 1);
  };
  while (w.length > 1) {
    const i = w.reduce((m, x, k) => (x[0] < w[m][0] ? k : m), 0);
    if (w.length <= MAKS_SLUPKOW && w[i][0] >= calosc * 0.004) break;
    polacz(i);
  }
  return w;
}

/** Wykres zrobionego treningu: z okrążeń, a gdy ich brak – z czasu w strefach (kolejno od strefy 1). */
export function slupkiWykonania(a: DaneStref & { intervals?: unknown; ftp?: unknown; lthr?: unknown }): Slupek[] {
  const okrazenia = (Array.isArray(a.intervals) ? (a.intervals as Json[]) : []).filter((x) => (liczba(x?.moving_time) ?? 0) > 0);
  if (okrazenia.length >= 3) {
    const [ftp, lthr] = [liczba(a.ftp), liczba(a.lthr)];
    const [pole, prog, rodzaj] = ftp && okrazenia.some((x) => liczba(x.avg_watts)) ? (["avg_watts", ftp, "power"] as const) : (["avg_hr", lthr, "hr"] as const);
    if (prog && okrazenia.some((x) => liczba(x[pole]))) {
      return uprosc(
        okrazenia.map((x) => {
          const pct = Math.round(((liczba(x[pole]) ?? 0) / prog) * 100);
          const z = liczba(x.zone);
          return [liczba(x.moving_time)!, pct, z && z >= 1 ? Math.min(z, ILE_STREF) : strefa(pct, rodzaj)];
        })
      );
    }
  }
  const s = strefyTreningu(a)?.sekundy;
  if (!s) return [];
  const calosc = suma(s);
  return s.flatMap((x, i): Slupek[] => (x >= calosc * 0.01 ? [[x, WYSOKOSC_STREFY[i], i + 1]] : []));
}

/** Wykres treningu zaplanowanego w intervals.icu (kroki z workout_doc). */
export function slupkiPlanu(doc: unknown): Slupek[] {
  const d = (typeof doc === "object" ? doc : null) as Json | null;
  const [ftp, lthr, tempo] = [liczba(d?.ftp), liczba(d?.lthr), liczba(d?.threshold_pace)];
  const kroki = krokiPlanu(d, ftp, lthr);
  if (!kroki.some((k) => k.cel)) return [];
  const procent = (k: KrokPlanu): number | null => {
    const prog = k.cel && { power: ftp, hr: lthr, pace: tempo }[k.cel.rodzaj];
    return prog && k.cel ? Math.round(((k.cel.od + k.cel.do) / 2 / prog) * 100) : null;
  };
  return uprosc(
    kroki.map((k) => {
      const pct = procent(k);
      return [k.sekundy, pct ?? 45, pct === null ? 1 : strefa(pct, k.cel!.rodzaj)];
    })
  );
}
