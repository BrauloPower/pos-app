// Progi zawodnika osobno dla sportów (FTP, tętno progowe, tempo progowe) i przeliczanie % ↔ wartości.

import { rodzajSportu } from "@/lib/format-sport";
import type { RodzajCelu } from "./kroki";

export interface Progi {
  ftp?: number | null; // W
  lthr?: number | null; // bpm
  tempo?: number | null; // prędkość progowa w m/s
}
export type ProgiSportow = Partial<Record<"rower" | "bieg" | "plywanie", Progi>>;

export function progiDla(p: ProgiSportow | null | undefined, sport: string | null | undefined): Progi {
  const r = rodzajSportu(sport);
  if (r === "rower" || r === "bieg" || r === "plywanie") return p?.[r] ?? {};
  // narty, joga itd.: brak własnych progów – tętno jak w biegu
  return { lthr: p?.bieg?.lthr ?? p?.rower?.lthr ?? null };
}

export const progCelu = (rodzaj: RodzajCelu, p: Progi | null | undefined): number | null =>
  (rodzaj === "power" ? p?.ftp : rodzaj === "hr" ? p?.lthr : p?.tempo) || null;

export const jednostkaCelu = (rodzaj: RodzajCelu, sport?: string | null) =>
  rodzaj === "power" ? "W" : rodzaj === "hr" ? "ud./min" : sport === "Swim" ? "min/100 m" : "min/km";

const mmss = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;

/** % progu → „250”, „158” albo „4:30”. */
export function wartoscZProcentu(rodzaj: RodzajCelu, pct: number, prog: number, sport?: string | null): string {
  if (rodzaj === "pace") return mmss((sport === "Swim" ? 100 : 1000) / ((prog * pct) / 100));
  return String(Math.round((prog * pct) / 100));
}

export function zakresWartosci(rodzaj: RodzajCelu, od: number, doo: number, prog: number, sport?: string | null, lacznik = "–"): string {
  const [a, b] = [wartoscZProcentu(rodzaj, od, prog, sport), wartoscZProcentu(rodzaj, doo, prog, sport)];
  return a === b ? a : `${a}${lacznik}${b}`;
}

/** „4:30–4:15”, „150-160” albo „250” → % progu (w kolejności wpisania); null = niepoprawne. */
export function procentyZWartosci(rodzaj: RodzajCelu, tekst: string, prog: number, sport?: string | null): { od: number; do: number } | null {
  const cz = tekst.trim().split(/\s*(?:[-–→]|do)\s*/);
  if (cz.length < 1 || cz.length > 2) return null;
  const pct = cz.map((t) => {
    let x: number;
    if (rodzaj === "pace") {
      const m = t.match(/^(\d{1,2})[:.,](\d{2})$/);
      const s = m && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : 0;
      x = s ? ((sport === "Swim" ? 100 : 1000) / s / prog) * 100 : NaN;
    } else x = /^\d{2,4}$/.test(t) ? (Number(t) / prog) * 100 : NaN;
    return Math.round(x);
  });
  if (pct.some((x) => !(x >= 20 && x <= 250))) return null;
  return { od: pct[0], do: pct[1] ?? pct[0] };
}

/* ----------- Zamiana celu między mocą, tętnem i tempem (te same strefy) ----------- */

const SKALA: Record<RodzajCelu, number[]> = {
  power: [40, 60, 76, 90, 100, 106, 121, 150],
  hr: [65, 81, 90, 94, 98, 100, 106, 110],
  pace: [68, 78, 88, 95, 100, 103, 111, 122],
};

export function przeliczProcent(pct: number, z: RodzajCelu, na: RodzajCelu): number {
  if (z === na) return pct;
  const [a, b] = [SKALA[z], SKALA[na]];
  if (pct <= a[0]) return b[0];
  for (let i = 1; i < a.length; i++) if (pct <= a[i]) return Math.round(b[i - 1] + ((pct - a[i - 1]) / (a[i] - a[i - 1])) * (b[i] - b[i - 1]));
  return b[b.length - 1];
}
