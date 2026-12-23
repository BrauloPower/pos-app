// Struktura treningu w aplikacji: kroki i bloki powtórzeń z celami w % progu.
// Ten sam format służy do: edytora, podglądu u zawodnika, wysyłki do intervals.icu
// (tekst w składni intervals.icu) i analizy realizacji (workout_doc).

import { jednostkaCelu, progCelu, przeliczProcent, zakresWartosci, type Progi } from "./progi";

export type RodzajCelu = "power" | "hr" | "pace";

export interface Cel {
  rodzaj: RodzajCelu; // power = % FTP, hr = % tętna progowego (LTHR), pace = % tempa progowego
  od: number;
  do: number;
}

/** Zakres kadencji: rower w obr./min, bieg w krokach/min. */
export interface Kadencja {
  od: number;
  do: number;
}

export interface Krok {
  typ: "krok";
  czas?: number | null; // sekundy
  dystans?: number | null; // metry
  cel?: Cel | null;
  kadencja?: Kadencja | null;
  rampa?: boolean; // płynna zmiana od → do (np. rozgrzewka); w ERG trenażer narasta stopniowo
  opis?: string;
}

export interface Blok {
  typ: "blok";
  powtorzenia: number;
  kroki: Krok[];
}

export type Element = Krok | Blok;

export const SPORTY = [
  { kod: "Ride", nazwa: "Rower" },
  { kod: "VirtualRide", nazwa: "Rower – trenażer (ERG)" },
  { kod: "Run", nazwa: "Bieg" },
  { kod: "Swim", nazwa: "Pływanie" },
  { kod: "WeightTraining", nazwa: "Siłownia" },
  { kod: "Yoga", nazwa: "Joga / mobilność" },
  { kod: "NordicSki", nazwa: "Narty biegowe" },
  { kod: "Hike", nazwa: "Wędrówka" },
  { kod: "Other", nazwa: "Inne / regeneracja" },
] as const;

/** Sporty planowane krokami; w pozostałych trener wpisuje czas i TSS ręcznie. */
export const SPORTY_Z_KROKAMI = new Set<string>(["Ride", "VirtualRide", "Run", "Swim"]);

export const jednostkaKadencji = (sport?: string | null) => (sport === "Run" ? "kroków/min" : "obr./min");

function poprawnaKadencja(od: unknown, doo: unknown): Kadencja | null {
  const [a, b] = [Math.round(Number(od)), Math.round(Number(doo))];
  if (!(a >= 20 && b >= 20 && a <= 250 && b <= 250)) return null;
  return { od: Math.min(a, b), do: Math.max(a, b) };
}

/** „85–95” albo „90”; puste lub niepoprawne = brak celu. */
export function tekstNaKadencje(t: string): Kadencja | null {
  const m = t.trim().match(/^(\d{2,3})(?:\s*[-–]\s*(\d{2,3}))?$/);
  return m ? poprawnaKadencja(m[1], m[2] ?? m[1]) : null;
}

export function kadencjaTekst(k: Kadencja | null | undefined, lacznik = "–"): string {
  return !k ? "" : k.od === k.do ? `${k.od}` : `${k.od}${lacznik}${k.do}`;
}

/** Kadencja najmocniejszego kroku, który ją ma – do karty w kalendarzu. */
export function kadencjaTreningu(kroki: Element[]): Kadencja | null {
  let wynik: Kadencja | null = null;
  let moc = -1;
  for (const k of kroki.flatMap((e) => (e.typ === "blok" ? e.kroki : [e]))) {
    const m = k.cel ? k.cel.od + k.cel.do : 0;
    if (k.kadencja && m > moc) [wynik, moc] = [k.kadencja, m];
  }
  return wynik;
}

export const NAZWA_CELU: Record<RodzajCelu, string> = {
  power: "% FTP",
  hr: "% tętna progowego",
  pace: "% tempa progowego",
};

/** Bezpieczne wczytanie kroków z bazy / formularza. */
export function parsujKroki(v: unknown): Element[] {
  if (!Array.isArray(v)) return [];
  const krok = (k: unknown): Krok | null => {
    if (!k || typeof k !== "object") return null;
    const o = k as Record<string, unknown>;
    const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : null);
    const c = o.cel as Record<string, unknown> | null | undefined;
    const cel =
      c && ["power", "hr", "pace"].includes(String(c.rodzaj)) && n(c.od) && n(c.do)
        ? { rodzaj: c.rodzaj as RodzajCelu, od: Math.round(n(c.od)!), do: Math.round(n(c.do)!) }
        : null;
    const rampa = o.rampa === true && !!cel && cel.od !== cel.do;
    // zwykły zakres zawsze rosnąco; rampa może opadać (schłodzenie)
    if (cel && !rampa && cel.od > cel.do) [cel.od, cel.do] = [cel.do, cel.od];
    const czas = n(o.czas);
    const dystans = n(o.dystans);
    if (!czas && !dystans) return null;
    const kad = o.kadencja as Record<string, unknown> | null | undefined;
    const kadencja = kad ? poprawnaKadencja(kad.od, kad.do) : null;
    return { typ: "krok", czas, dystans, cel, ...(kadencja ? { kadencja } : {}), ...(rampa ? { rampa } : {}), opis: typeof o.opis === "string" ? o.opis.slice(0, 80) : "" };
  };
  const wynik: Element[] = [];
  for (const e of v) {
    if (e && typeof e === "object" && (e as { typ?: string }).typ === "blok") {
      const b = e as { powtorzenia?: unknown; kroki?: unknown };
      const kroki = (Array.isArray(b.kroki) ? b.kroki : []).map(krok).filter((k): k is Krok => k !== null);
      const reps = Math.min(Math.max(Math.round(Number(b.powtorzenia) || 1), 1), 50);
      if (kroki.length) wynik.push({ typ: "blok", powtorzenia: reps, kroki });
    } else {
      const k = krok(e);
      if (k) wynik.push(k);
    }
  }
  return wynik;
}

/** Płaska lista kroków (z rozwinięciem powtórzeń). */
export function rozwin(kroki: Element[]): Krok[] {
  return kroki.flatMap((e) => (e.typ === "blok" ? Array.from({ length: e.powtorzenia }, () => e.kroki).flat() : [e]));
}

/** Czas, dystans i szacowany TSS (IF = środek zakresu celu). */
export function podsumuj(kroki: Element[]): { sekundy: number; metry: number; tss: number } {
  let sekundy = 0;
  let metry = 0;
  let tss = 0;
  for (const k of rozwin(kroki)) {
    const IF = k.cel ? (k.cel.od + k.cel.do) / 200 : 0.55;
    const czas = k.czas ?? null;
    if (czas) {
      sekundy += czas;
      tss += (czas / 3600) * IF * IF * 100;
    }
    if (k.dystans) metry += k.dystans;
  }
  return { sekundy, metry, tss: Math.round(tss) };
}

/** Sposoby sterowania intensywnością w danym sporcie; pierwszy jest domyślny. */
export function celeSportu(sport?: string | null): RodzajCelu[] {
  if (sport === "Run") return ["pace", "hr", "power"];
  if (sport === "Swim") return ["pace", "hr"];
  if (sport === "Ride" || sport === "VirtualRide") return ["power", "hr"];
  return ["hr", "power"];
}

/** Najczęstszy rodzaj celu w treningu. */
export function glownyCel(kroki: Element[]): RodzajCelu | null {
  const n = { power: 0, hr: 0, pace: 0 };
  for (const k of kroki.flatMap((e) => (e.typ === "blok" ? e.kroki : [e]))) if (k.cel) n[k.cel.rodzaj]++;
  const [r, ile] = (Object.entries(n) as [RodzajCelu, number][]).sort((a, b) => b[1] - a[1])[0];
  return ile ? r : null;
}

/** Ten sam trening sterowany inaczej (np. moc → tętno): cele przechodzą do odpowiadających im stref. */
export function zmienCele(kroki: Element[], na: RodzajCelu): Element[] {
  const krok = (k: Krok): Krok => {
    if (!k.cel || k.cel.rodzaj === na) return k;
    let od = przeliczProcent(k.cel.od, k.cel.rodzaj, na);
    let doo = przeliczProcent(k.cel.do, k.cel.rodzaj, na);
    // tętna i tempa nie da się trzymać co do 1% – z jednej wartości robimy wąski zakres
    if (od === doo && na !== "power") [od, doo] = [od - 2, doo + 2];
    return { ...k, cel: { rodzaj: na, od, do: doo }, rampa: k.rampa && od !== doo };
  };
  return kroki.map((e) => (e.typ === "blok" ? { ...e, kroki: e.kroki.map(krok) } : krok(e)));
}

/** Szacowany czas kroku na dystans z tempa progowego (m/s); null = nie da się policzyć. */
function sekundyZTempa(k: Krok, tempo: number | null | undefined): number | null {
  if (k.czas) return k.czas;
  if (!k.dystans || !tempo) return null;
  const pct = k.cel ? przeliczProcent((k.cel.od + k.cel.do) / 2, k.cel.rodzaj, "pace") : 75;
  return Math.round(k.dystans / ((tempo * pct) / 100));
}

/** Czas i TSS razem z krokami na dystans – gdy znamy tempo progowe. */
export function oszacujZTempa(kroki: Element[], tempo: number | null | undefined): { sekundy: number; tss: number } | null {
  const plaskie = rozwin(kroki);
  if (!tempo || !plaskie.some((k) => !k.czas && k.dystans)) return null;
  return podsumujCzasy(plaskie.map((k) => ({ ...k, czas: sekundyZTempa(k, tempo), dystans: null })));
}

const podsumujCzasy = (kroki: Element[]) => {
  const { sekundy, tss } = podsumuj(kroki);
  return { sekundy, tss };
};

/** Czas i TSS wpisane przez trenera; null = policz z kroków. */
export interface Reczne {
  sekundy: number | null;
  tss: number | null;
}

export function poprawneReczne(r: unknown): Reczne {
  const o = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
  const n = (x: unknown, min: number, max: number) => (typeof x === "number" && Number.isFinite(x) && x >= min && x <= max ? Math.round(x) : null);
  return { sekundy: n(o.sekundy, 1, 24 * 3600), tss: n(o.tss, 0, 2000) };
}

/** Wartości zapisane w bazie, jeśli różnią się od wyliczonych z kroków (czyli wpisane ręcznie). */
export function reczneZBazy(steps: unknown, sekundy: number | null | undefined, tss: number | null | undefined): Reczne | null {
  const s = podsumuj(parsujKroki(steps));
  const r = {
    sekundy: sekundy != null && sekundy !== s.sekundy ? sekundy : null,
    tss: tss != null && Number(tss) !== (s.tss || null) ? Number(tss) : null,
  };
  return r.sekundy === null && r.tss === null ? null : r;
}

function czasTekst(s: number): string {
  if (s % 3600 === 0) return `${s / 3600}h`;
  if (s >= 60 && s % 60 === 0) return `${s / 60}m`;
  if (s > 60) return `${Math.floor(s / 60)}m${s % 60}s`;
  return `${s}s`;
}

function dystansTekst(m: number): string {
  return m >= 1000 && m % 100 === 0 ? `${m / 1000}km` : `${m}mtr`;
}

function celTekst(c: Cel): string {
  const zakres = c.od === c.do ? `${c.od}%` : `${c.od}-${c.do}%`;
  return c.rodzaj === "power" ? zakres : c.rodzaj === "hr" ? `${zakres} LTHR` : `${zakres} Pace`;
}

function krokTekst(k: Krok, sport?: string): string {
  // Bieg: intervals.icu zna tylko cel w rpm, więc kroki/min idą jako wskazówka na zegarku.
  const wskazowka = k.kadencja && sport === "Run" ? `kadencja ${kadencjaTekst(k.kadencja, " do ")}` : "";
  const opis = [(k.opis ?? "").replace(/[\r\n-]+/g, " ").trim(), wskazowka].filter(Boolean).join(" ");
  const kad = k.kadencja && sport !== "Run" ? ` ${kadencjaTekst(k.kadencja, "-")}rpm` : "";
  const ile = k.czas ? czasTekst(k.czas) : k.dystans ? dystansTekst(k.dystans) : "";
  return `- ${opis ? opis + " " : ""}${ile}${k.cel ? (k.rampa ? " ramp " : " ") + celTekst(k.cel) : ""}${kad}`.trimEnd();
}

/** Opis treningu w składni intervals.icu (z niego intervals.icu buduje trening na zegarek). */
export function tekstIntervals(kroki: Element[], sport?: string): string {
  const linie: string[] = [];
  for (const e of kroki) {
    if (e.typ === "blok") {
      if (linie.length && linie.at(-1) !== "") linie.push("");
      linie.push(`${e.powtorzenia}x`);
      for (const k of e.kroki) linie.push(krokTekst(k, sport));
      linie.push("");
    } else {
      linie.push(krokTekst(e, sport));
    }
  }
  return linie.join("\n").trim();
}

/** workout_doc w formacie intervals.icu (do analizy realizacji przed wysłaniem). */
export function workoutDoc(kroki: Element[], tempoProgowe?: number | null): Record<string, unknown> {
  const jednostka = { power: "%ftp", hr: "%lthr", pace: "%pace" } as const;
  const krok = (k: Krok) => ({
    ...(sekundyZTempa(k, tempoProgowe) ? { duration: sekundyZTempa(k, tempoProgowe) } : {}),
    ...(k.dystans ? { distance: k.dystans } : {}),
    ...(k.cel
      ? {
          [k.cel.rodzaj]:
            k.cel.od === k.cel.do
              ? { value: k.cel.od, units: jednostka[k.cel.rodzaj] }
              : { start: k.cel.od, end: k.cel.do, units: jednostka[k.cel.rodzaj] },
        }
      : {}),
    ...(k.rampa ? { ramp: true } : {}),
    text: k.opis ?? "",
  });
  return { ...(tempoProgowe ? { threshold_pace: tempoProgowe } : {}), steps: kroki.map((e) => (e.typ === "blok" ? { reps: e.powtorzenia, steps: e.kroki.map(krok) } : krok(e))) };
}

/** Czytelny opis kroku po polsku, z wartościami bezwzględnymi, jeśli znamy progi zawodnika. */
export function opisKroku(k: Krok, progi?: Progi, sport?: string | null): string {
  const ile = k.czas
    ? k.czas >= 60
      ? `${Math.floor(k.czas / 60)}′${k.czas % 60 ? `${k.czas % 60}″` : ""}`
      : `${k.czas}″`
    : k.dystans
      ? k.dystans >= 1000
        ? `${(k.dystans / 1000).toLocaleString("pl-PL")} km`
        : `${k.dystans} m`
      : "";
  let cel = "";
  if (k.cel) {
    const zakres = k.cel.od === k.cel.do ? `${k.cel.od}%` : k.rampa ? `płynnie ${k.cel.od}→${k.cel.do}%` : `${k.cel.od}–${k.cel.do}%`;
    const { rodzaj, od, do: doo } = k.cel;
    const prog = progCelu(rodzaj, progi);
    const wart = prog ? `${zakresWartosci(rodzaj, od, doo, prog, sport, k.rampa ? "→" : "–")} ${jednostkaCelu(rodzaj, sport)}` : "";
    const nazwa = rodzaj === "power" ? "FTP" : rodzaj === "hr" ? "LTHR" : "tempa progowego";
    // tempo i tętno czyta się w min/km i uderzeniach, więc idą pierwsze
    cel = !wart ? `${zakres} ${nazwa}` : rodzaj === "power" ? `${zakres} ${nazwa} (${wart})` : `${wart} (${zakres} ${nazwa})`;
  }
  const kad = k.kadencja ? `${kadencjaTekst(k.kadencja)} ${jednostkaKadencji(sport)}` : "";
  return [k.opis, ile, cel, kad].filter(Boolean).join(" · ");
}

/** Skrót treści treningu – do wykrywania zmian po wysyłce. */
export function skrot(t: {
  day: string;
  sport: string;
  name: string;
  description: string | null;
  steps: unknown;
  exercises?: unknown;
  duration_secs: number | null;
  tss_est: number | null;
}): string {
  // Ręczny czas / TSS i ćwiczenia dokładamy tylko, gdy są – skróty wcześniej wysłanych treningów się nie zmieniają.
  const r = reczneZBazy(t.steps, t.duration_secs, t.tss_est);
  const cw = Array.isArray(t.exercises) && t.exercises.length ? [t.exercises] : [];
  const s = JSON.stringify([t.day, t.sport, t.name, t.description ?? "", t.steps, ...(r ? [r.sekundy, r.tss] : []), ...cw]);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/* ------------------------------ Wykres schodków ------------------------------ */

export interface Odcinek {
  start: number; // s od początku (oś wykresu)
  dlugosc: number; // s
  od: number; // % na początku odcinka
  do: number; // % na końcu (rampa) – przy zakresie górna granica
  srodek: number; // % do wysokości słupka (środek zakresu, w ERG trenażer trzyma tę wartość)
  rampa: boolean;
  rodzaj: RodzajCelu | null;
  element: number; // indeks elementu (krok albo blok)
  krok: number | null; // indeks kroku w bloku
  powtorzenie: number | null;
}

/** Szacowany czas kroku na dystans (tylko do szerokości na wykresie). */
function sekundyKroku(k: Krok, sport?: string): number {
  if (k.czas) return k.czas;
  const m = k.dystans ?? 0;
  const naMetr = sport === "Swim" ? 1.9 : sport === "Run" ? 0.3 : 0.12;
  return Math.max(10, Math.round(m * naMetr));
}

/** Odcinki do narysowania schodków (powtórzenia rozwinięte). */
export function odcinki(kroki: Element[], sport?: string): Odcinek[] {
  const wynik: Odcinek[] = [];
  let t = 0;
  const dodaj = (k: Krok, element: number, krok: number | null, powtorzenie: number | null) => {
    const dl = sekundyKroku(k, sport);
    const od = k.cel?.od ?? 45;
    const doo = k.cel?.do ?? 45;
    wynik.push({
      start: t,
      dlugosc: dl,
      od,
      do: doo,
      srodek: (od + doo) / 2,
      rampa: !!k.rampa,
      rodzaj: k.cel?.rodzaj ?? null,
      element,
      krok,
      powtorzenie,
    });
    t += dl;
  };
  kroki.forEach((e, i) => {
    if (e.typ === "blok") {
      for (let r = 0; r < e.powtorzenia; r++) e.kroki.forEach((k, j) => dodaj(k, i, j, r));
    } else dodaj(e, i, null, null);
  });
  return wynik;
}

/**
 * Strefa 1–7 z % progu – do kolorów schodków.
 * Moc (% FTP) wg Coggana: do 55 regeneracja, 56–75 tlen, 76–90 tempo, 91–105 próg, 106–120 VO2max, 121–150 beztlenowa, wyżej sprint.
 * Tempo biegu (% tempa progowego, więcej = szybciej) i tętno (% LTHR) – odpowiedniki stref 1–6.
 */
export function strefa(pct: number, rodzaj: RodzajCelu | null): number {
  const progi = rodzaj === "hr" ? [81, 90, 94, 100, 106] : rodzaj === "pace" ? [78, 88, 95, 103, 111] : [56, 76, 91, 106, 121, 151];
  let z = 1;
  for (const p of progi) if (Math.round(pct) >= p) z++;
  return z;
}

/** Strefy 1–7: błękit, zielony, żółty, pomarańczowy, czerwony, różowy, fiolet (sąsiednie kolory rozróżnialne także dla daltonistów). */
export const KOLORY_STREF = ["#6EC1FF", "#22C07A", "#FFD02E", "#FF8A1F", "#F0343C", "#DB4CC0", "#8D63FF"];
export const NAZWY_STREF = ["regeneracja", "tlen", "tempo", "próg", "VO2max", "beztlenowa", "sprint"];
