// Lista ćwiczeń treningu siłowego / motorycznego: wpisana ręcznie albo wczytana z Excela.

export interface Cwiczenie {
  nazwa: string;
  serie: string;
  powt: string;
  ciezar: string;
  przerwa: string;
  uwagi: string;
  /** ćwiczenie z biblioteki – zawodnik może otworzyć film i opis */
  cw?: string;
  /** numer w programie, np. „2a” w superserii */
  nr?: string;
}

export type PoleCwiczenia = Exclude<keyof Cwiczenie, "cw" | "nr">;

export const POLA: { pole: PoleCwiczenia; nazwa: string; przyklad: string; max: number }[] = [
  { pole: "nazwa", nazwa: "Ćwiczenie", przyklad: "Przysiad ze sztangą", max: 200 },
  { pole: "serie", nazwa: "Serie", przyklad: "4", max: 20 },
  { pole: "powt", nazwa: "Powtórzenia", przyklad: "6", max: 30 },
  { pole: "ciezar", nazwa: "Ciężar / % 1RM", przyklad: "75% 1RM", max: 40 },
  { pole: "przerwa", nazwa: "Przerwa", przyklad: "2:30", max: 20 },
  { pole: "uwagi", nazwa: "Uwagi", przyklad: "tempo 3-1-1", max: 520 },
];

const MAKS = 80;
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const pusteCwiczenie = (): Cwiczenie => ({ nazwa: "", serie: "", powt: "", ciezar: "", przerwa: "", uwagi: "" });

export function parsujCwiczenia(v: unknown): Cwiczenie[] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, MAKS)
    .map((x) => {
      const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
      const c = pusteCwiczenie();
      for (const p of POLA) c[p.pole] = String(o[p.pole] ?? "").replace(/\s+/g, " ").trim().slice(0, p.max);
      if (typeof o.cw === "string" && ID.test(o.cw)) c.cw = o.cw;
      if (typeof o.nr === "string" && /^(\d{1,2}[a-z]?|•)$/.test(o.nr)) c.nr = o.nr;
      return c;
    })
    .filter((c) => c.nazwa);
}

/** Wiersz z samą nazwą to nagłówek części, np. „Rozgrzewka”. */
export const czyNaglowek = (c: Cwiczenie) => !!c.nazwa && !c.cw && !c.nr && !c.serie && !c.powt && !c.ciezar && !c.przerwa && !c.uwagi;

export const seriePowt = (c: Cwiczenie) => (c.serie && c.powt ? `${c.serie} × ${c.powt}` : c.serie ? `${c.serie} ser.` : c.powt);

/** Ćwiczenia jako tekst do opisu w intervals.icu. Bez „-” na początku wiersza, bo tak intervals.icu oznacza kroki treningu. */
export function tekstCwiczen(lista: Cwiczenie[]): string {
  let n = 0;
  return lista
    .map((c) => {
      if (czyNaglowek(c)) return c.nazwa.toUpperCase();
      n++;
      const szczegoly = [seriePowt(c), c.ciezar, c.przerwa ? `przerwa ${c.przerwa}` : "", c.uwagi].filter(Boolean).join(", ");
      return `${c.nr === "•" ? "•" : `${c.nr ?? n}.`} ${c.nazwa}${szczegoly ? `: ${szczegoly}` : ""}`;
    })
    .join("\n");
}

/* -------------------------------- Z arkusza -------------------------------- */

const ZNANE: [PoleCwiczenia, RegExp][] = [
  ["nazwa", /^(cwiczeni|nazwa|exercise)/],
  ["serie", /^(seri|ilosc serii|liczba serii|sets?\b|s$)/],
  ["powt", /^(powt|ilosc powt|liczba powt|reps?\b|p$|czas)/],
  ["ciezar", /(ciezar|obciazeni|%|1rm|kg|weight|load)/],
  ["przerwa", /^(przerw|odpocz|rest)/],
  ["uwagi", /^(uwag|notat|koment|tempo|opis|wskazow|notes?)/],
];
const uprosc = (s: string) =>
  s.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

function rozpoznaj(wiersz: string[]): Partial<Record<PoleCwiczenia, number>> {
  const w: Partial<Record<PoleCwiczenia, number>> = {};
  wiersz.forEach((kom, i) => {
    const t = uprosc(kom);
    if (!t || t.length > 40) return;
    const p = ZNANE.find(([pole, re]) => w[pole] === undefined && re.test(t));
    if (p) w[p[0]] = i;
  });
  return w;
}

/**
 * Zamienia wiersze arkusza na ćwiczenia. Szuka wiersza z nagłówkami (może być pod tytułem);
 * bez nagłówków przyjmuje kolejność kolumn ze wzoru.
 */
export function cwiczeniaZArkusza(wiersze: string[][]): { tytul: string | null; cwiczenia: Cwiczenie[]; naglowki: boolean } {
  let start = 0;
  let mapa: Partial<Record<PoleCwiczenia, number>> = {};
  const nr = wiersze.slice(0, 20).findIndex((w) => {
    const m = rozpoznaj(w);
    return m.nazwa !== undefined && Object.keys(m).length >= 2;
  });
  const naglowki = nr >= 0;
  if (naglowki) {
    mapa = rozpoznaj(wiersze[nr]);
    start = nr + 1;
  } else {
    // Bez nagłówków: pierwsza kolumna z samymi numerami (1, 2, 3…) to liczba porządkowa
    const dane = wiersze.filter((w) => w.some(Boolean));
    const lp = dane.length > 1 && dane.every((w) => /^\d{0,2}\.?$/.test(w[0] ?? ""));
    POLA.forEach((p, i) => (mapa[p.pole] = i + (lp ? 1 : 0)));
  }
  const tytul = naglowki ? (wiersze.slice(0, nr).flat().find((x) => x.trim().length > 2)?.trim().slice(0, 120) ?? null) : null;
  const lista = wiersze.slice(start).map((w) => {
    const c = pusteCwiczenie();
    for (const p of POLA) {
      const i = mapa[p.pole];
      if (i !== undefined) c[p.pole] = w[i] ?? "";
    }
    // Nagłówek części wpisany w innej kolumnie niż ćwiczenie (np. scalone komórki)
    if (!c.nazwa.trim()) {
      const pelne = w.filter((x) => x.trim());
      if (pelne.length === 1 && /\p{L}{3}/u.test(pelne[0])) return { ...pusteCwiczenie(), nazwa: pelne[0] };
    }
    return c;
  });
  return { tytul, cwiczenia: parsujCwiczenia(lista.filter((c) => c.nazwa.trim())), naglowki };
}
