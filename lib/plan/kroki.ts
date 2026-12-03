// Struktura treningu w aplikacji: kroki i bloki powtórzeń z celami w % progu.
// Ten sam format służy do: edytora, podglądu u zawodnika, wysyłki do intervals.icu
// (tekst w składni intervals.icu) i analizy realizacji (workout_doc).

export type RodzajCelu = "power" | "hr" | "pace";

export interface Cel {
  rodzaj: RodzajCelu; // power = % FTP, hr = % tętna progowego (LTHR), pace = % tempa progowego
  od: number;
  do: number;
}

export interface Krok {
  typ: "krok";
  czas?: number | null; // sekundy
  dystans?: number | null; // metry
  cel?: Cel | null;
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
  { kod: "Other", nazwa: "Inne / regeneracja" },
] as const;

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
    return { typ: "krok", czas, dystans, cel, ...(rampa ? { rampa } : {}), opis: typeof o.opis === "string" ? o.opis.slice(0, 80) : "" };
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

function krokTekst(k: Krok): string {
  const opis = (k.opis ?? "").replace(/[\r\n-]+/g, " ").trim();
  const ile = k.czas ? czasTekst(k.czas) : k.dystans ? dystansTekst(k.dystans) : "";
  return `- ${opis ? opis + " " : ""}${ile}${k.cel ? (k.rampa ? " ramp " : " ") + celTekst(k.cel) : ""}`.trimEnd();
}

/** Opis treningu w składni intervals.icu (z niego intervals.icu buduje trening na zegarek). */
export function tekstIntervals(kroki: Element[]): string {
  const linie: string[] = [];
  for (const e of kroki) {
    if (e.typ === "blok") {
      if (linie.length && linie.at(-1) !== "") linie.push("");
      linie.push(`${e.powtorzenia}x`);
      for (const k of e.kroki) linie.push(krokTekst(k));
      linie.push("");
    } else {
      linie.push(krokTekst(e));
    }
  }
  return linie.join("\n").trim();
}

/** workout_doc w formacie intervals.icu (do analizy realizacji przed wysłaniem). */
export function workoutDoc(kroki: Element[]): Record<string, unknown> {
  const jednostka = { power: "%ftp", hr: "%lthr", pace: "%pace" } as const;
  const krok = (k: Krok) => ({
    ...(k.czas ? { duration: k.czas } : {}),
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
  return { steps: kroki.map((e) => (e.typ === "blok" ? { reps: e.powtorzenia, steps: e.kroki.map(krok) } : krok(e))) };
}

function zakresW(c: Cel, prog: number, jedn: string, rampa?: boolean): string {
  const a = Math.round((c.od / 100) * prog);
  const b = Math.round((c.do / 100) * prog);
  return a === b ? `${a} ${jedn}` : `${a}${rampa ? "→" : "–"}${b} ${jedn}`;
}

/** Czytelny opis kroku po polsku, z wartościami bezwzględnymi, jeśli znamy progi zawodnika. */
export function opisKroku(k: Krok, progi?: { ftp?: number | null; lthr?: number | null }): string {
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
    if (k.cel.rodzaj === "power") {
      cel = `${zakres} FTP` + (progi?.ftp ? ` (${zakresW(k.cel, progi.ftp, "W", k.rampa)})` : "");
    } else if (k.cel.rodzaj === "hr") {
      cel = `${zakres} LTHR` + (progi?.lthr ? ` (${zakresW(k.cel, progi.lthr, "bpm", k.rampa)})` : "");
    } else {
      cel = `${zakres} tempa progowego`;
    }
  }
  return [k.opis, ile, cel].filter(Boolean).join(" · ");
}

/** Skrót treści treningu – do wykrywania zmian po wysyłce. */
export function skrot(t: { day: string; sport: string; name: string; description: string | null; steps: unknown }): string {
  const s = JSON.stringify([t.day, t.sport, t.name, t.description ?? "", t.steps]);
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
 * Strefa 1–6 z % progu – do kolorów schodków.
 * Moc (% FTP): <60 regeneracja, 60–75 Z2, 76–89 tempo, 90–105 próg, 106–120 VO2max, >120 beztlenowa.
 * Tempo biegu (% tempa progowego, więcej = szybciej) i tętno (% LTHR) – odpowiedniki tych stref.
 */
export function strefa(pct: number, rodzaj: RodzajCelu | null): number {
  const progi = rodzaj === "hr" ? [81, 90, 94, 100, 106] : rodzaj === "pace" ? [78, 88, 95, 103, 111] : [60, 76, 90, 106, 121];
  let z = 1;
  for (const p of progi) if (Math.round(pct) >= p) z++;
  return z;
}

/** Błękit, zielony, żółty, pomarańczowy, czerwony, bordowy. */
export const KOLORY_STREF = ["#7CC8F0", "#2DB37A", "#F2C230", "#F08A2C", "#E03A3A", "#8B1A2B"];
export const NAZWY_STREF = ["regeneracja", "Z2 tlen", "tempo", "próg", "VO2max", "beztlenowa"];
