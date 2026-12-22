import { dodajDni } from "@/lib/daty";
import { sumaStref, type DaneStref, type SumaStref } from "./strefy-czas";

// Ostatnie 6 tygodni (tyle obejmuje CTL) na tle 3 miesięcy – średnio na tydzień.

export const DNI_6_TYG = 42;
export const DNI_3_MIES = 91;

export interface OkresTreningu {
  tygodnie: number; // ile tygodni danych obejmuje okres
  strefy: SumaStref;
  tss: number;
  czas: number;
  treningi: number;
}

export interface Porownanie {
  szesc: OkresTreningu;
  trzy: OkresTreningu;
  odDnia: string | null; // pierwszy dzień z danymi, gdy historia jest krótsza niż 3 miesiące
  forma: { day: string; ctl: number; atl: number | null }[];
}

export function porownaj(
  treningi: (DaneStref & { day: string; czas: number | null })[],
  tssDnia: { day: string; tss: number }[],
  wellness: { day: string; ctl: number | null; atl: number | null }[],
  pierwszyDzien: string | null,
  dzis: string
): Porownanie {
  const poczatek = (dni: number) => dodajDni(dzis, -(dni - 1));
  const krotko = pierwszyDzien !== null && pierwszyDzien > poczatek(DNI_3_MIES);
  const okres = (dni: number): OkresTreningu => {
    const od = krotko && pierwszyDzien > poczatek(dni) ? pierwszyDzien : poczatek(dni);
    const t = treningi.filter((x) => x.day >= od && x.day <= dzis);
    const ileDni = Math.round((Date.parse(dzis) - Date.parse(od)) / 864e5) + 1;
    return {
      tygodnie: Math.max(1, ileDni / 7),
      strefy: sumaStref(t),
      tss: tssDnia.filter((x) => x.day >= od && x.day <= dzis).reduce((s, x) => s + x.tss, 0),
      czas: t.reduce((s, x) => s + (x.czas ?? 0), 0),
      treningi: t.length,
    };
  };
  return {
    szesc: okres(DNI_6_TYG),
    trzy: okres(DNI_3_MIES),
    odDnia: krotko ? pierwszyDzien : null,
    forma: wellness.filter((w): w is { day: string; ctl: number; atl: number | null } => w.ctl !== null && w.day >= poczatek(DNI_3_MIES) && w.day <= dzis).sort((a, b) => a.day.localeCompare(b.day)),
  };
}
