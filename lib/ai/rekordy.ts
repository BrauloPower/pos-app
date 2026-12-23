import { czas, dystans, liczbaPL, NAZWA_SPORTU, rodzajSportu, tempoLubPredkosc, type RodzajSportu } from "@/lib/format-sport";

// Wyszukiwanie i rekordy we własnych treningach zawodnika. Liczy kod, nie model.

export interface TreningR {
  id: string;
  day: string;
  sport: string | null;
  name: string | null;
  moving_time: number | null;
  distance: number | null;
  elevation_gain: number | null;
  training_load: number | null;
  np_watts: number | null;
  avg_watts: number | null;
  max_watts: number | null;
  avg_speed: number | null;
  avg_hr: number | null;
  realization_pct: number | null;
}
export const KOLUMNY_REKORDOW = "id, day, sport, name, moving_time, distance, elevation_gain, training_load, np_watts, avg_watts, max_watts, avg_speed, avg_hr, realization_pct";

const pl = (t: TreningR) => rodzajSportu(t.sport) === "plywanie";
/** Miara → pole, wskaźnik z ustawień widoczności, opis i zapis wartości. `min` = najkrótszy trening, który się liczy (s). */
export const MIARY = {
  czas: { pole: "moving_time", wskaznik: "moving_time", nazwa: "najdłuższy czas", min: 0, zapis: (t: TreningR) => czas(t.moving_time) },
  dystans: { pole: "distance", wskaznik: "distance", nazwa: "największy dystans", min: 0, zapis: (t: TreningR) => dystans(t.distance, pl(t)) },
  przewyzszenie: { pole: "elevation_gain", wskaznik: "elevation_gain", nazwa: "największe przewyższenie", min: 0, zapis: (t: TreningR) => `${liczbaPL(t.elevation_gain)} m w górę` },
  tss: { pole: "training_load", wskaznik: "training_load", nazwa: "największe obciążenie", min: 0, zapis: (t: TreningR) => `TSS ${liczbaPL(t.training_load)}` },
  np: { pole: "np_watts", wskaznik: "np_watts", nazwa: "najwyższa moc NP", min: 1200, zapis: (t: TreningR) => `NP ${liczbaPL(t.np_watts)} W` },
  srednia_moc: { pole: "avg_watts", wskaznik: "avg_watts", nazwa: "najwyższa średnia moc", min: 1200, zapis: (t: TreningR) => `śr. moc ${liczbaPL(t.avg_watts)} W` },
  maks_moc: { pole: "max_watts", wskaznik: "max_watts", nazwa: "najwyższa moc maksymalna", min: 0, zapis: (t: TreningR) => `maks. moc ${liczbaPL(t.max_watts)} W` },
  predkosc: { pole: "avg_speed", wskaznik: "pace", nazwa: "najszybszy (średnio)", min: 1200, zapis: (t: TreningR) => `śr. ${tempoLubPredkosc(t.avg_speed, t.sport)}` },
  srednie_tetno: { pole: "avg_hr", wskaznik: "hr", nazwa: "najwyższe średnie tętno", min: 1200, zapis: (t: TreningR) => `śr. tętno ${liczbaPL(t.avg_hr)}` },
  realizacja: { pole: "realization_pct", wskaznik: "realization", nazwa: "najlepsza realizacja planu", min: 0, zapis: (t: TreningR) => `realizacja ${liczbaPL(t.realization_pct)}%` },
} as const satisfies Record<string, { pole: keyof TreningR; wskaznik: string; nazwa: string; min: number; zapis: (t: TreningR) => string }>;
export type Miara = keyof typeof MIARY;

const liczba = (x: unknown) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? null : Number(x));
/** Realizacja 130% nie jest lepsza niż 100%, więc liczy się odległość od 100. */
const wartosc = (t: TreningR, m: Miara) => {
  const v = liczba(t[MIARY[m].pole]);
  return v === null || v <= 0 ? null : m === "realizacja" ? -Math.abs(v - 100) : v;
};
/** Trening ze Stravy przychodzi bez danych – nie da się go porównać. */
export const bezDanych = (t: TreningR) => t.sport === null && t.moving_time === null;

export interface Filtr {
  sport?: RodzajSportu | null;
  od?: string | null;
  do?: string | null;
  nazwa?: string | null;
}
const prosto = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l");

export function filtruj(lista: TreningR[], f: Filtr): TreningR[] {
  const n = f.nazwa ? prosto(f.nazwa) : "";
  return lista.filter(
    (t) => !bezDanych(t) && (!f.sport || rodzajSportu(t.sport) === f.sport) && (!f.od || t.day >= f.od) && (!f.do || t.day <= f.do) && (!n || prosto(t.name ?? "").includes(n))
  );
}

export function najlepsze(lista: TreningR[], m: Miara, ile = 1): TreningR[] {
  return lista
    .filter((t) => wartosc(t, m) !== null && (t.moving_time ?? 0) >= MIARY[m].min)
    .sort((a, b) => wartosc(b, m)! - wartosc(a, m)! || b.day.localeCompare(a.day))
    .slice(0, ile);
}

export const widoczneMiary = (widoczny: (k: string) => boolean): Miara[] => (Object.keys(MIARY) as Miara[]).filter((m) => widoczny(MIARY[m].wskaznik));

export function wierszRekordu(t: TreningR, miary: Miara[]): string {
  const w = miary.filter((m) => wartosc(t, m) !== null).map((m) => MIARY[m].zapis(t));
  return `${t.day} | ${NAZWA_SPORTU[rodzajSportu(t.sport)]} | ${(t.name ?? "bez nazwy").replace(/[[\]\n]/g, " ").slice(0, 80)} | ${w.join(", ")} | raport:${t.id}`;
}
