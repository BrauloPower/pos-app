// Progi i strefy zawodnika w formacie intervals.icu (ustawienia sportu).
// Moc i tempo: górne granice stref w % progu; tętno: w ud./min, ostatnia = tętno maksymalne.

type Json = Record<string, unknown>;

export const SPORTY_PROGOW = [
  { typ: "Ride", nazwa: "Rower" },
  { typ: "Run", nazwa: "Bieg" },
  { typ: "Swim", nazwa: "Pływanie" },
  { typ: "Other", nazwa: "Inne" },
] as const;
export type TypSportu = (typeof SPORTY_PROGOW)[number]["typ"];

export interface UstawieniaSportu {
  typ: TypSportu;
  ftp: number | null;
  lthr: number | null;
  maxHr: number | null;
  tempo: number | null; // sekundy na km (pływanie: na 100 m)
  moc: number[];
  tetno: number[];
  strefyTempa: number[];
  nazwyMocy: string[];
  nazwyTetna: string[];
  nazwyTempa: string[];
}

/** Zmiany z formularza; pole pominięte = bez zmian. */
export interface ZmianyProgow {
  ftp?: number;
  lthr?: number;
  maxHr?: number;
  tempo?: number;
  moc?: number[];
  tetno?: number[];
  strefyTempa?: number[];
}

export const BEZ_LIMITU = 999;
/** Domyślne strefy tempa (% tempa progowego), gdy zawodnik nie ma jeszcze własnych. */
export const STREFY_TEMPA = [77.5, 87.7, 94.3, 100, 103.4, 111.5, BEZ_LIMITU];
const dystans = (typ: string) => (typ === "Swim" ? 100 : 1000);

const liczba = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : null);
const lista = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is number => typeof v === "number" && Number.isFinite(v)) : []);
const nazwy = (x: unknown, n: number) => Array.from({ length: n }, (_, i) => (Array.isArray(x) && typeof x[i] === "string" && x[i] ? (x[i] as string) : `Strefa ${i + 1}`));

export function znajdzUstawienia(dane: unknown, typ: TypSportu): Json | null {
  return Array.isArray(dane) ? ((dane as Json[]).find((u) => Array.isArray(u?.types) && (u.types as unknown[]).includes(typ)) ?? null) : null;
}

export function czytajUstawienia(dane: unknown): UstawieniaSportu[] {
  return SPORTY_PROGOW.flatMap(({ typ }) => {
    const u = znajdzUstawienia(dane, typ);
    if (!u) return [];
    const mps = liczba(u.threshold_pace);
    const moc = lista(u.power_zones);
    const tetno = lista(u.hr_zones);
    const strefyTempa = lista(u.pace_zones);
    return [
      {
        typ,
        ftp: liczba(u.ftp),
        lthr: liczba(u.lthr),
        maxHr: liczba(u.max_hr),
        tempo: mps ? Math.round(dystans(typ) / mps) : null,
        moc,
        tetno,
        strefyTempa,
        nazwyMocy: nazwy(u.power_zone_names, moc.length),
        nazwyTetna: nazwy(u.hr_zone_names, tetno.length),
        nazwyTempa: nazwy(u.pace_zone_names, strefyTempa.length || STREFY_TEMPA.length),
      },
    ];
  });
}

const rosnace = (t: number[]) => t.every((x, i) => i === 0 || x > t[i - 1]);

/** Sprawdza zmiany względem obecnych ustawień; zwraca komunikat błędu albo null. */
export function bladZmian(z: ZmianyProgow, u: UstawieniaSportu): string | null {
  const poza = (x: number | undefined, min: number, max: number) => x !== undefined && !(Number.isFinite(x) && x >= min && x <= max);
  if (poza(z.ftp, 40, 700)) return "FTP musi być między 40 a 700 W.";
  if (poza(z.lthr, 80, 230)) return "Tętno progowe musi być między 80 a 230.";
  if (poza(z.maxHr, 100, 250)) return "Tętno maksymalne musi być między 100 a 250.";
  if (u.typ === "Swim" ? poza(z.tempo, 45, 330) : poza(z.tempo, 130, 720))
    return u.typ === "Swim" ? "Tempo progowe musi być między 0:45 a 5:30 na 100 m." : "Tempo progowe musi być między 2:10 a 12:00 na km.";
  const [lthr, max] = [z.lthr ?? u.lthr, z.maxHr ?? u.maxHr];
  if (lthr && max && lthr >= max) return "Tętno progowe musi być niższe od maksymalnego.";
  for (const [t, ile, nazwa, gora] of [
    [z.moc, u.moc.length, "mocy", 400],
    [z.tetno, u.tetno.length, "tętna", 250],
    [z.strefyTempa, u.strefyTempa.length || STREFY_TEMPA.length, "tempa", 300],
  ] as const) {
    if (!t) continue;
    const granice = t.filter((x) => x !== BEZ_LIMITU);
    if (t.length !== ile || !granice.every((x) => Number.isFinite(x) && x > 0 && x <= gora) || !rosnace(t)) return `Granice stref ${nazwa} muszą rosnąć od najniższej do najwyższej.`;
  }
  return null;
}

/** Pełne ustawienia sportu po zmianach – reszta pól intervals.icu zostaje nietknięta. */
export function polaczUstawienia(surowe: Json, z: ZmianyProgow, typ: TypSportu): { cialo: Json; przeliczTetno: boolean } {
  const cialo: Json = { ...surowe };
  if (z.ftp !== undefined) cialo.ftp = Math.round(z.ftp);
  if (z.lthr !== undefined) cialo.lthr = Math.round(z.lthr);
  if (z.maxHr !== undefined) cialo.max_hr = Math.round(z.maxHr);
  if (z.moc) cialo.power_zones = z.moc;
  if (z.tetno) cialo.hr_zones = z.tetno.map(Math.round);
  if (z.tempo !== undefined) cialo.threshold_pace = dystans(typ) / z.tempo;
  const strefy = z.strefyTempa ?? (z.tempo !== undefined && !lista(surowe.pace_zones).length ? STREFY_TEMPA : null);
  if (strefy) {
    cialo.pace_zones = strefy;
    if (!Array.isArray(surowe.pace_zone_names)) cialo.pace_zone_names = strefy.map((_, i) => `Strefa ${i + 1}`);
  }
  return { cialo, przeliczTetno: !z.tetno && (z.lthr !== undefined || z.maxHr !== undefined) };
}
