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
/** 7 stref mocy Coggana (% FTP). */
export const COGGAN_MOC = [55, 75, 90, 105, 120, 150, BEZ_LIMITU];
const COGGAN_TETNO = [68, 83, 94, 105]; // % tętna progowego; piąta strefa sięga tętna maksymalnego
const NAZWY_TETNA = ["Regeneracja", "Wytrzymałość", "Tempo", "Próg", "VO2max"];

/** 5 stref tętna Coggana w ud./min. */
export function cogganTetno(lthr: number | null, maxHr: number | null): number[] | null {
  if (!lthr || !maxHr || maxHr <= lthr) return null;
  const g = COGGAN_TETNO.map((p) => Math.round((p * lthr) / 100));
  g[3] = Math.min(g[3], maxHr - 1);
  return [...g, maxHr];
}

// Fabryczne 7 stref intervals.icu (% LTHR): rower i pozostałe sporty
const FABRYCZNE = [
  [80.5, 89.5, 93.5, 99.5, 102.5, 105.5],
  [84.5, 89.5, 94.5, 99.5, 102.5, 105.5],
];
const bliskie = (a: number[], b: number[], tol: number) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= tol);

/** Strefy, których nikt nie ustawiał ręcznie: puste, fabryczne albo Coggana. */
export function strefyTetnaDomyslne(u: Pick<UstawieniaSportu, "tetno" | "lthr" | "maxHr">): boolean {
  if (!u.tetno.length) return true;
  if (!u.lthr) return false;
  const coggan = cogganTetno(u.lthr, u.maxHr);
  if (coggan && bliskie(u.tetno, coggan, 1)) return true;
  return u.tetno.length === 7 && FABRYCZNE.some((f) => bliskie(u.tetno.slice(0, 6), f.map((p) => (p * u.lthr!) / 100), 2.5));
}

/** Strefy tętna dla podanych progów: domyślnie Coggana, a własne granice przesuwają się razem z progiem. */
export function strefyTetna(u: Pick<UstawieniaSportu, "tetno" | "lthr" | "maxHr">, lthr: number | null, maxHr: number | null): number[] {
  if (strefyTetnaDomyslne(u)) return cogganTetno(lthr, maxHr) ?? u.tetno;
  const k = lthr && u.lthr ? lthr / u.lthr : 1;
  return u.tetno.map((x, i) => (i === u.tetno.length - 1 ? (maxHr ?? x) : Math.round(x * k)));
}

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

export const nazwyTetna = (n: number) => (n === NAZWY_TETNA.length ? NAZWY_TETNA : nazwy(null, n));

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
    [z.moc, [u.moc.length, COGGAN_MOC.length], "mocy", 400],
    [z.tetno, [u.tetno.length, NAZWY_TETNA.length], "tętna", 250],
    [z.strefyTempa, [u.strefyTempa.length, STREFY_TEMPA.length], "tempa", 300],
  ] as const) {
    if (!t) continue;
    const granice = t.filter((x) => x !== BEZ_LIMITU);
    if (!t.length || !(ile as readonly number[]).includes(t.length) || !granice.every((x) => Number.isFinite(x) && x > 0 && x <= gora) || !rosnace(t)) return `Granice stref ${nazwa} muszą rosnąć od najniższej do najwyższej.`;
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
  if (z.tetno) {
    cialo.hr_zones = z.tetno.map(Math.round);
    if (!Array.isArray(surowe.hr_zone_names) || surowe.hr_zone_names.length !== z.tetno.length)
      cialo.hr_zone_names = nazwyTetna(z.tetno.length);
  }
  if (z.tempo !== undefined) cialo.threshold_pace = dystans(typ) / z.tempo;
  const strefy = z.strefyTempa ?? (z.tempo !== undefined && !lista(surowe.pace_zones).length ? STREFY_TEMPA : null);
  if (strefy) {
    cialo.pace_zones = strefy;
    if (!Array.isArray(surowe.pace_zone_names)) cialo.pace_zone_names = strefy.map((_, i) => `Strefa ${i + 1}`);
  }
  return { cialo, przeliczTetno: !z.tetno && (z.lthr !== undefined || z.maxHr !== undefined) };
}
