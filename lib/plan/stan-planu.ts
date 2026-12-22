import { dodajDni, krotkiDzien, poniedzialek } from "@/lib/daty";

// Kropka przy zawodniku: czy plan sięga końca tygodnia, choćby jutra, czy już się skończył.

export type StanPlanu = { kolor: "zielony" | "szary" | "czerwony"; opis: string };

/** Zakres dni potrzebny do policzenia stanu: od jutra do wtorku po końcu tygodnia. W niedzielę liczy się już kolejny tydzień. */
export function zakresStanu(dzis: string): { jutro: string; koniec: string; zapas: string } {
  const jutro = dodajDni(dzis, 1);
  const koniec = dodajDni(poniedzialek(jutro), 6);
  return { jutro, koniec, zapas: dodajDni(koniec, 2) };
}

/** `dni` – dni z zaplanowanym treningiem albo zawodami. Dni wolne w środku planu nie psują stanu. */
export function stanPlanu(dni: string[], dzis: string): StanPlanu {
  const { jutro, koniec, zapas } = zakresStanu(dzis);
  const ostatni = dni.filter((d) => d >= jutro && d <= koniec).sort().at(-1);
  // wolna niedziela: plan jest pełny, jeśli od poniedziałku lub wtorku są już kolejne treningi
  const dalej = dni.some((d) => d > koniec && d <= zapas);
  if (ostatni === koniec || (dalej && (ostatni || jutro === koniec))) return { kolor: "zielony", opis: "plan do końca tygodnia" };
  if (ostatni) return { kolor: "szary", opis: `plan do: ${krotkiDzien(ostatni)} ${ostatni.slice(8)}.${ostatni.slice(5, 7)}` };
  return { kolor: "czerwony", opis: "brak planu od jutra" };
}
