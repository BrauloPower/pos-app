import { dniTygodnia, dodajDni } from "@/lib/daty";
import { REGULY } from "@/lib/plan/analiza";
import { tssZAtl } from "@/lib/plan/obciazenie";

// Obciążenie zawodnika tydzień po tygodniu dla trenera motorycznego: same liczby, bez treningów.

export interface ObciazenieDnia {
  athlete_id: string;
  day: string;
  actual_load: number | null;
  actual_secs: number | null;
  planned_load: number | null;
  planned_secs: number | null;
  sessions: number;
  planned_sessions: number;
}
export interface FormaDnia {
  athlete_id: string;
  day: string;
  ctl: number | null;
  atl: number | null;
  bez_tss: number; // treningi bez TSS (ze Stravy) – brak odtwarzamy z ATL
}
export interface Dzien {
  day: string;
  tss: number;
  plan: number;
}
export interface TydzienObciazenia {
  pon: string;
  tss: number;
  plan: number;
  sekundy: number;
  sekundyPlan: number;
  ctl: number | null;
  atl: number | null;
  tsb: number | null; // na niedzielę: CTL − ATL
  prognoza: boolean;
  dni: Dzien[];
}

const n = (x: unknown) => (x === null || x === undefined ? null : Number(x));

/** `obc` i `forma` jednego zawodnika; dane formy powinny sięgać dnia przed pierwszym tygodniem. */
export function tygodnieObciazenia(obc: ObciazenieDnia[], forma: FormaDnia[], pony: string[], dzis: string): TydzienObciazenia[] {
  const o = new Map(obc.map((x) => [x.day, x]));
  const f = new Map(forma.map((x) => [x.day, x]));
  const atl = new Map(forma.filter((x) => x.atl !== null).map((x) => [x.day, Number(x.atl)]));
  const dzien = (d: string): Dzien => {
    let tss = n(o.get(d)?.actual_load) ?? 0;
    if (d < dzis && (f.get(d)?.bez_tss ?? 0) > 0) {
      const calosc = tssZAtl(atl, d);
      if (calosc !== null && calosc - tss > 1) tss = calosc;
    }
    return { day: d, tss, plan: n(o.get(d)?.planned_load) ?? 0 };
  };

  // Prognoza jak u trenera głównego: od ostatniej znanej formy, dalej z planowanym TSS
  const znana = forma.filter((x) => x.day < dzis && x.ctl !== null && x.atl !== null).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  const przyszla = new Map<string, { ctl: number; atl: number }>();
  if (znana && pony.length) {
    let [c, a] = [Number(znana.ctl), Number(znana.atl)];
    for (let d = dzis, i = 0; d <= dodajDni(pony[pony.length - 1], 6) && i < 200; d = dodajDni(d, 1), i++) {
      const tss = dzien(d).plan;
      c += (tss - c) / 42;
      a += (tss - a) / 7;
      przyszla.set(d, { ctl: c, atl: a });
    }
  }

  return pony.map((pon) => {
    const dni = dniTygodnia(pon).map(dzien);
    let koniec: { ctl: number; atl: number } | null = null;
    let prognoza = false;
    for (const { day } of dni) {
      if (day < dzis) {
        const x = f.get(day);
        if (x && x.ctl !== null && x.atl !== null) koniec = { ctl: Number(x.ctl), atl: Number(x.atl) };
      } else if (przyszla.has(day)) {
        koniec = przyszla.get(day)!;
        prognoza = true;
      }
    }
    return {
      pon,
      dni,
      tss: dni.reduce((s, d) => s + d.tss, 0),
      plan: dni.reduce((s, d) => s + d.plan, 0),
      sekundy: dni.reduce((s, d) => s + (n(o.get(d.day)?.actual_secs) ?? 0), 0),
      sekundyPlan: dni.reduce((s, d) => s + (n(o.get(d.day)?.planned_secs) ?? 0), 0),
      ctl: koniec?.ctl ?? null,
      atl: koniec?.atl ?? null,
      tsb: koniec ? koniec.ctl - koniec.atl : null,
      prognoza,
    };
  });
}

/** Ostatnia znana forma (dzisiejsza albo z ostatniego dnia z danymi). */
export function formaTeraz(forma: FormaDnia[], dzis: string): { day: string; ctl: number; atl: number; tsb: number } | null {
  const x = forma.filter((y) => y.day <= dzis && y.ctl !== null && y.atl !== null).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  return x ? { day: x.day, ctl: Number(x.ctl), atl: Number(x.atl), tsb: Number(x.ctl) - Number(x.atl) } : null;
}

/** Ocena formy według tych samych progów, co analiza trenera głównego. */
export const stanFormy = (tsb: number) =>
  tsb < REGULY.tsbNisko ? { kolor: "#FF7A7A", nazwa: "duże zmęczenie" } : tsb > REGULY.tsbSwiezo ? { kolor: "#5CC8FF", nazwa: "świeży" } : { kolor: "#4ADE94", nazwa: "w normie" };
