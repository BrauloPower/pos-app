import { dodajDni } from "@/lib/daty";

// Treningi pobrane przez intervals.icu ze Stravy przychodzą bez żadnych danych (ograniczenie Stravy),
// ale intervals.icu wlicza je do ATL. Z dziennej zmiany ATL można więc odtworzyć brakujący TSS.

const ZANIK = Math.exp(-1 / 7); // ATL: średnia wykładnicza z 7 dni

/** TSS dnia odtworzony z ATL (null, gdy brakuje dnia lub poprzedniego dnia). */
export function tssZAtl(atl: Map<string, number>, dzien: string): number | null {
  const dzis = atl.get(dzien);
  const wczoraj = atl.get(dodajDni(dzien, -1));
  if (dzis === undefined || wczoraj === undefined) return null;
  return Math.max(0, Math.round((dzis - wczoraj * ZANIK) / (1 - ZANIK)));
}

/**
 * Brakujący TSS w dniach, w których jest trening bez TSS. Dzisiejszy dzień pomijamy, bo ATL jest jeszcze niepełny.
 * Zwraca sumę na dzień oraz TSS treningu, gdy tego dnia tylko jeden był bez danych.
 */
export function brakujacyTss(
  treningi: { id: string; day: string; tss: number | null }[],
  wellness: { day: string; atl: number | null }[],
  dzis: string
): { dni: Map<string, number>; treningi: Map<string, number> } {
  const atl = new Map(wellness.filter((w) => w.atl !== null).map((w) => [w.day, Number(w.atl)]));
  const wynik = { dni: new Map<string, number>(), treningi: new Map<string, number>() };
  for (const day of new Set(treningi.filter((t) => t.tss === null && t.day < dzis).map((t) => t.day))) {
    const zDnia = treningi.filter((t) => t.day === day);
    const calosc = tssZAtl(atl, day);
    if (calosc === null) continue;
    const brak = Math.round(calosc - zDnia.reduce((s, t) => s + (t.tss ?? 0), 0));
    if (brak <= 1) continue; // różnica z zaokrągleń
    wynik.dni.set(day, brak);
    const puste = zDnia.filter((t) => t.tss === null);
    if (puste.length === 1) wynik.treningi.set(puste[0].id, brak);
  }
  return wynik;
}
