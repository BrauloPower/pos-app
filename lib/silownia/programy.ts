// Programy siłowe (cykle): typy, zapis z pól formularza, superserie, ciężar w kg lub % maksimum
// i lista ćwiczeń, którą zawodnik widzi w planie.
import { dodajDni, roznicaDni } from "@/lib/daty";
import { parsujCwiczenia, type Cwiczenie as WierszPlanu } from "@/lib/plan/cwiczenia";
import { pelnaNazwa, poprawneId } from "./cwiczenia";

export type Jednostka = "reps" | "seconds" | "meters";
export type JednostkaCiezaru = "kg" | "procent";
export type StatusProgramu = "szkic" | "aktywny" | "zakonczony";

export const JEDNOSTKI: { kod: Jednostka; nazwa: string; skrot: string }[] = [
  { kod: "reps", nazwa: "powtórzenia", skrot: "powt." },
  { kod: "seconds", nazwa: "sekundy", skrot: "s" },
  { kod: "meters", nazwa: "metry", skrot: "m" },
];
export const MAKS_TYGODNI = 26;
export const MAKS_SESJI = 10;
export const MAKS_WIERSZY = 40;

export interface Cel {
  week_no: number;
  target_load: number | null;
  target_pct: number | null;
  target_rpe: number | null;
  sets: number | null;
  reps_min: number | null;
  reps_max: number | null;
}
export interface Pozycja {
  id: string | null;
  exercise_id: string;
  superset_group: number | null;
  sets: number;
  reps_min: number;
  reps_max: number;
  unit: Jednostka;
  per_side: boolean;
  tempo: string | null;
  rest_min_s: number | null;
  rest_max_s: number | null;
  note: string | null;
  load_unit: JednostkaCiezaru;
  cele: Cel[];
}
export interface Sesja {
  id: string | null;
  label: string;
  warmup_template_id: string | null;
  minutes: number | null;
  tss: number | null;
  weekday: number | null;
  pozycje: Pozycja[];
}
export interface Program {
  id: string | null;
  athlete_id: string | null;
  source_template_id: string | null;
  name: string;
  goal: string | null;
  notes: string | null;
  cycle_weeks: number;
  status: StatusProgramu;
  start_date: string | null;
  updated_at: string | null;
  sesje: Sesja[];
}
export interface PozycjaRozgrzewki {
  exercise_id: string;
  quantity: string | null;
  tempo: string | null;
  note: string | null;
}
export interface Rozgrzewka {
  id: string;
  name: string;
  /** można ją zmieniać (własna albo trener główny) */
  moja: boolean;
  /** w ilu programach jest używana */
  uzycia: number;
  pozycje: PozycjaRozgrzewki[];
}
export interface Maksimum {
  id: string;
  athlete_id: string;
  exercise_id: string;
  max_kg: number;
  from_load: number | null;
  from_reps: number | null;
  day: string;
}

/* ------------------------------ Liczby i teksty ------------------------------ */

export const liczba = (n: number): string => String(Math.round(n * 100) / 100).replace(".", ",");

/** „62,5” → 62.5; puste → null; błędne → undefined */
export function czytajLiczbe(t: string, min: number, maks: number): number | null | undefined {
  const s = t.trim().replace(",", ".").replace(/\s*(kg|%)$/i, "");
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return undefined;
  const n = Number(s);
  return n >= min && n <= maks ? n : undefined;
}

/** „8-10” → [8, 10]; „8” → [8, 8] */
export function czytajZakres(t: string): [number, number] | null {
  const m = /^\s*(\d{1,5})\s*(?:[-–—]\s*(\d{1,5}))?\s*$/.exec(t);
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] ? Number(m[2]) : a;
  return a >= 1 && b >= a && b <= 10000 ? [a, b] : null;
}
export const tekstZakresu = (a: number, b: number): string => (a === b ? String(a) : `${a}-${b}`);

const sekundy = (t: string): number | null => {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : /^\d{1,4}$/.test(t) ? Number(t) : null;
};
/** „90”, „90-120”, „2:00-2:30”, „2-3 min” → sekundy; puste → [null, null]; błędne → null */
export function czytajPrzerwe(t: string): [number | null, number | null] | null {
  const minuty = /min\.?$/i.test(t.trim());
  const s = t.trim().replace(/\s*(s|sek\.?|min\.?)$/i, "");
  if (!s) return [null, null];
  const cz = s.split(/\s*[-–—]\s*/);
  if (cz.length > 2) return null;
  const w = cz.map((x) => (minuty && /^\d{1,2}([.,]\d)?$/.test(x) ? Math.round(Number(x.replace(",", ".")) * 60) : sekundy(x)));
  if (w.some((x) => x === null || x > 1800)) return null;
  const [a, b] = w as number[];
  return b === undefined || b === a ? [a, null] : b > a ? [a, b] : null;
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
export function tekstPrzerwy(a: number | null, b: number | null): string {
  if (a === null) return "";
  if ((b ?? a) <= 120) return `${b ? `${a}-${b}` : a} s`;
  return `${b ? `${mmss(a)}-${mmss(b)}` : mmss(a)} min`;
}

/** Inne serie w jednym tygodniu: „4x6-8”, „4” (same serie) albo „x6” (same powtórzenia). */
export function czytajSerieTygodnia(t: string): { sets: number | null; reps: [number, number] | null } | null {
  const s = t.trim();
  if (!s) return { sets: null, reps: null };
  const m = /^(\d{1,2})?\s*(?:[x×*]\s*([\d\s–—-]+))?$/i.exec(s);
  if (!m) return null;
  const sets = m[1] ? Number(m[1]) : null;
  const reps = m[2] ? czytajZakres(m[2]) : null;
  if ((m[2] && !reps) || (sets !== null && (sets < 1 || sets > 30))) return null;
  return { sets, reps };
}

/* ------------------------------ Maksimum ------------------------------ */

/** Ciężar z procentu maksimum, zaokrąglony do 2,5 kg. */
export const kilogramy = (pct: number, maks: number): number => Math.max(2.5, Math.round((maks * pct) / 100 / 2.5) * 2.5);

/** Maksimum oszacowane z serii (wzór Epleya), zaokrąglone do 0,5 kg. */
export const szacujMaks = (kg: number, powt: number): number => Math.round((powt === 1 ? kg : kg * (1 + powt / 30)) * 2) / 2;

/** Najnowsze maksimum w każdym ćwiczeniu. */
export function aktualneMaksima(lista: Maksimum[]): Map<string, Maksimum> {
  const w = new Map<string, Maksimum>();
  for (const m of lista) {
    const byl = w.get(m.exercise_id);
    if (!byl || byl.day < m.day) w.set(m.exercise_id, m);
  }
  return w;
}

export function tekstCiezaru(jednostka: JednostkaCiezaru, cel: Pick<Cel, "target_load" | "target_pct" | "target_rpe"> | undefined, maks: number | undefined): string {
  if (!cel) return "";
  const ciezar =
    jednostka === "procent"
      ? cel.target_pct !== null && (maks ? `${liczba(cel.target_pct)}% · ${liczba(kilogramy(cel.target_pct, maks))} kg` : `${liczba(cel.target_pct)}% maks.`)
      : cel.target_load !== null && `${liczba(cel.target_load)} kg`;
  return [ciezar, cel.target_rpe !== null && `RPE ${liczba(cel.target_rpe)}`].filter(Boolean).join(" · ");
}

/* ------------------------------ Superserie ------------------------------ */

/** Grupy tylko z sąsiadujących wierszy, numerowane po kolei; pojedynczy wiersz to nie superseria. */
export function normalizujGrupy<T extends { grupa: number | null }>(lista: T[]): T[] {
  const wynik: T[] = [];
  let nr = 0;
  for (let i = 0; i < lista.length; ) {
    let j = i + 1;
    while (j < lista.length && lista[i].grupa !== null && lista[j].grupa === lista[i].grupa) j++;
    const grupa = j - i > 1 ? ++nr : null;
    for (; i < j; i++) wynik.push(lista[i].grupa === grupa ? lista[i] : { ...lista[i], grupa });
  }
  return wynik;
}

/** 1, 2a, 2b, 3… */
export function etykiety(grupy: (number | null)[]): string[] {
  let nr = 0;
  let litera = 0;
  return grupy.map((g, i) => {
    if (g !== null && i > 0 && grupy[i - 1] === g) litera++;
    else {
      nr++;
      litera = 0;
    }
    return g === null ? String(nr) : `${nr}${String.fromCharCode(97 + litera)}`;
  });
}

/* ------------------------------ Formularz ------------------------------ */

export interface CelForm {
  ciezar: string;
  rpe: string;
  serie: string;
}
export interface PozycjaForm {
  klucz: string;
  id: string | null;
  exercise_id: string;
  grupa: number | null;
  serie: string;
  powt: string;
  unit: Jednostka;
  per_side: boolean;
  tempo: string;
  przerwa: string;
  uwaga: string;
  load_unit: JednostkaCiezaru;
  cele: Record<number, CelForm>;
}
export interface SesjaForm {
  klucz: string;
  id: string | null;
  label: string;
  warmup_template_id: string;
  minuty: string;
  tss: string;
  weekday: number | null;
  pozycje: PozycjaForm[];
}
export interface ProgramForm {
  id: string | null;
  athlete_id: string | null;
  name: string;
  goal: string;
  notes: string;
  tygodni: number;
  updated_at: string | null;
  sesje: SesjaForm[];
}

let licznik = 0;
export const nowyKlucz = () => `n${++licznik}`;
export const pustyCel = (): CelForm => ({ ciezar: "", rpe: "", serie: "" });

export const nowaPozycja = (exercise_id: string, load_unit: JednostkaCiezaru = "kg"): PozycjaForm => ({
  klucz: nowyKlucz(), id: null, exercise_id, grupa: null, serie: "3", powt: "8-10", unit: "reps", per_side: false, tempo: "", przerwa: "90", uwaga: "", load_unit, cele: {},
});
export const nowaSesja = (label: string): SesjaForm => ({ klucz: nowyKlucz(), id: null, label, warmup_template_id: "", minuty: "60", tss: "40", weekday: null, pozycje: [] });

/** Pierwsza wolna litera: A, B, C… */
export function kolejnaLitera(sesje: { label: string }[]): string {
  const zajete = new Set(sesje.map((s) => s.label.trim().toUpperCase()));
  for (let i = 0; i < 26; i++) if (!zajete.has(String.fromCharCode(65 + i))) return String.fromCharCode(65 + i);
  return `Sesja ${sesje.length + 1}`;
}

export function doFormularza(p: Program): ProgramForm {
  return {
    id: p.id,
    athlete_id: p.athlete_id,
    name: p.name,
    goal: p.goal ?? "",
    notes: p.notes ?? "",
    tygodni: p.cycle_weeks,
    updated_at: p.updated_at,
    sesje: p.sesje.map((s, i) => ({
      klucz: s.id ?? `s${i}`,
      id: s.id,
      label: s.label,
      warmup_template_id: s.warmup_template_id ?? "",
      minuty: s.minutes?.toString() ?? "",
      tss: s.tss?.toString() ?? "",
      weekday: s.weekday,
      pozycje: s.pozycje.map((w, j) => ({
        klucz: w.id ?? `s${i}w${j}`,
        id: w.id,
        exercise_id: w.exercise_id,
        grupa: w.superset_group,
        serie: String(w.sets),
        powt: tekstZakresu(w.reps_min, w.reps_max),
        unit: w.unit,
        per_side: w.per_side,
        tempo: w.tempo ?? "",
        przerwa: w.rest_min_s === null ? "" : `${w.rest_min_s}${w.rest_max_s ? `-${w.rest_max_s}` : ""}`,
        uwaga: w.note ?? "",
        load_unit: w.load_unit,
        cele: Object.fromEntries(
          w.cele.map((c) => {
            const ciezar = w.load_unit === "procent" ? c.target_pct : c.target_load;
            const powt = c.reps_min !== null && c.reps_max !== null ? `x${tekstZakresu(c.reps_min, c.reps_max)}` : "";
            return [c.week_no, { ciezar: ciezar === null ? "" : liczba(ciezar), rpe: c.target_rpe === null ? "" : liczba(c.target_rpe), serie: `${c.sets ?? ""}${powt}` }];
          })
        ),
      })),
    })),
  };
}

export type PoleBledu = "serie" | "powt" | "tempo" | "przerwa" | "minuty" | "tss" | "label" | "name" | "exercise_id" | `t${number}` | `r${number}` | `s${number}`;
export interface BladPola {
  sesja: string | null; // klucz sesji
  wiersz: string | null; // klucz wiersza
  pole: PoleBledu;
  tekst: string;
}

const TEMPO = /^[0-9X]{4}$/;
export const porzadkujTempo = (t: string) => t.toUpperCase().replace(/[^0-9X]/g, "");

/** Sprawdza pola i zamienia je na program do zapisu. Błędy wskazują konkretne pole. */
export function zFormularza(f: ProgramForm): { sesje: Sesja[]; bledy: BladPola[] } {
  const bledy: BladPola[] = [];
  const tekst = (v: unknown, maks: number) => String(v ?? "").trim().slice(0, maks) || null;
  if (!tekst(f.name, 120)) bledy.push({ sesja: null, wiersz: null, pole: "name", tekst: "Wpisz nazwę programu." });
  if (f.sesje.length > MAKS_SESJI) bledy.push({ sesja: null, wiersz: null, pole: "name", tekst: `Program może mieć najwyżej ${MAKS_SESJI} sesji.` });
  const sesje = f.sesje.map((s) => {
    const label = tekst(s.label, 40);
    const gdzie = label ? `Sesja ${label}` : "Sesja";
    const zly = (wiersz: string | null, pole: PoleBledu, t: string) => bledy.push({ sesja: s.klucz, wiersz, pole, tekst: `${gdzie}: ${t}` });
    if (!label) zly(null, "label", "wpisz nazwę sesji.");
    const minuty = czytajLiczbe(s.minuty, 5, 600);
    const tss = czytajLiczbe(s.tss, 0, 1000);
    if (minuty === undefined) zly(null, "minuty", "czas to od 5 do 600 minut.");
    if (tss === undefined) zly(null, "tss", "TSS to od 0 do 1000.");
    if (s.pozycje.length > MAKS_WIERSZY) zly(null, "label", `najwyżej ${MAKS_WIERSZY} ćwiczeń w sesji.`);
    const pozycje = normalizujGrupy(s.pozycje);
    const nry = etykiety(pozycje.map((w) => w.grupa));
    return {
      id: s.id,
      label: label ?? "",
      warmup_template_id: poprawneId(s.warmup_template_id) ? s.warmup_template_id : null,
      minutes: minuty ? Math.round(minuty) : null,
      tss: tss === undefined || tss === null ? null : Math.round(tss),
      weekday: s.weekday && s.weekday >= 1 && s.weekday <= 7 ? s.weekday : null,
      pozycje: pozycje.map((w, i): Pozycja => {
        const zle = (pole: PoleBledu, t: string) => zly(w.klucz, pole, `ćwiczenie ${nry[i]} – ${t}`);
        const serie = czytajLiczbe(w.serie, 1, 30);
        if (!serie || serie % 1) zle("serie", "serie to liczba od 1 do 30.");
        const powt = czytajZakres(w.powt);
        if (!powt) zle("powt", "wpisz liczbę albo zakres, np. 8-10.");
        const tempo = porzadkujTempo(w.tempo);
        if (tempo && !TEMPO.test(tempo)) zle("tempo", "tempo to 4 znaki, np. 3010 lub 30X1.");
        const przerwa = czytajPrzerwe(w.przerwa);
        if (!przerwa) zle("przerwa", "przerwę wpisz jako 90, 90-120 albo 2:00.");
        if (!poprawneId(w.exercise_id)) zle("exercise_id", "wybierz ćwiczenie.");
        const cele: Cel[] = [];
        for (let t = 1; t <= f.tygodni; t++) {
          const c = w.cele[t];
          if (!c) continue;
          const procent = w.load_unit === "procent";
          const ciezar = procent ? czytajLiczbe(c.ciezar, 1, 150) : czytajLiczbe(c.ciezar, 0, 1000);
          if (ciezar === undefined) zle(`t${t}`, procent ? `tydzień ${t}: procent od 1 do 150.` : `tydzień ${t}: ciężar w kg, np. 62,5.`);
          const rpe = czytajLiczbe(c.rpe, 1, 10);
          if (rpe === undefined) zle(`r${t}`, `tydzień ${t}: RPE od 1 do 10.`);
          const inne = czytajSerieTygodnia(c.serie);
          if (!inne) zle(`s${t}`, `tydzień ${t}: serie wpisz jak 4x6-8.`);
          const cel: Cel = {
            week_no: t,
            target_load: procent ? null : (ciezar ?? null),
            target_pct: procent ? (ciezar ?? null) : null,
            target_rpe: rpe ?? null,
            sets: inne?.sets ?? null,
            reps_min: inne?.reps?.[0] ?? null,
            reps_max: inne?.reps?.[1] ?? null,
          };
          if (cel.target_load !== null || cel.target_pct !== null || cel.target_rpe !== null || cel.sets !== null || cel.reps_min !== null) cele.push(cel);
        }
        return {
          id: w.id,
          exercise_id: w.exercise_id,
          superset_group: w.grupa,
          sets: serie || 1,
          reps_min: powt?.[0] ?? 1,
          reps_max: powt?.[1] ?? 1,
          unit: JEDNOSTKI.some((j) => j.kod === w.unit) ? w.unit : "reps",
          per_side: !!w.per_side,
          tempo: tempo || null,
          rest_min_s: przerwa?.[0] ?? null,
          rest_max_s: przerwa?.[1] ?? null,
          note: tekst(w.uwaga, 500),
          load_unit: w.load_unit === "procent" ? "procent" : "kg",
          cele,
        };
      }),
    };
  });
  return { sesje, bledy };
}

/** Kopiuje cele tygodnia do wskazanych tygodni, z podwyżką w kg i w punktach procentowych. */
export function kopiujTydzien(pozycje: PozycjaForm[], z: number, doTyg: number[], plusKg: number, plusPct: number): PozycjaForm[] {
  return pozycje.map((w) => {
    const c = w.cele[z] ?? pustyCel();
    const baza = czytajLiczbe(c.ciezar, 0, 1000);
    const cele = { ...w.cele };
    doTyg.forEach((t, i) => {
      const plus = (w.load_unit === "procent" ? plusPct : plusKg) * (i + 1);
      cele[t] = { ...c, ciezar: baza ? liczba(Math.max(w.load_unit === "procent" ? 1 : 0, Math.min(w.load_unit === "procent" ? 150 : 1000, baza + plus))) : c.ciezar };
    });
    return { ...w, cele };
  });
}

/** Kopia bez identyfikatorów, np. przy przypisaniu szablonu albo „Kopiuj sesję”. */
export const bezId = (s: Sesja): Sesja => ({ ...s, id: null, pozycje: s.pozycje.map((w) => ({ ...w, id: null })) });
export const kopiaSesji = (s: SesjaForm, label: string): SesjaForm => ({
  ...s, klucz: nowyKlucz(), id: null, label, weekday: null, pozycje: s.pozycje.map((w) => ({ ...w, klucz: nowyKlucz(), id: null, cele: { ...w.cele } })),
});

/* ------------------------------ Terminy ------------------------------ */

/** Dzień sesji w danym tygodniu cyklu. Tydzień cyklu zaczyna się w dniu startu, niekoniecznie w poniedziałek. */
export function dataSesji(start: string, tydzien: number, weekday: number): string {
  const od = dodajDni(start, 7 * (tydzien - 1));
  const dt = new Date(od + "T12:00:00Z").getUTCDay() || 7;
  return dodajDni(od, (weekday - dt + 7) % 7);
}
export const koniecCyklu = (start: string, tygodni: number): string => dodajDni(start, 7 * tygodni - 1);
/** Numer trwającego tygodnia; 0 przed startem, tygodni + 1 po końcu. */
export function ktoryTydzien(start: string, tygodni: number, dzis: string): number {
  const r = roznicaDni(start, dzis);
  return r < 0 ? 0 : Math.min(tygodni + 1, Math.floor(r / 7) + 1);
}
/** Proponowane dni: równo w tygodniu, np. 3 sesje = pn, śr, pt. */
export const domyslneDni = (ile: number): number[] => ({ 1: [2], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5] })[ile] ?? Array.from({ length: ile }, (_, i) => (i % 7) + 1);

/* ------------------------------ Widok zawodnika ------------------------------ */

export interface DaneWidoku {
  cwiczenia: Map<string, { name: string; name_pl?: string | null }>;
  rozgrzewki: Map<string, { pozycje: PozycjaRozgrzewki[] }>;
  /** ćwiczenie → maksimum w kg */
  maksima: Map<string, number>;
}

/** Rozpisana sesja na dany tydzień – trafia do kalendarza i do planu zawodnika. */
export function listaSesji(s: Sesja, tydzien: number, d: DaneWidoku): WierszPlanu[] {
  const nazwa = (id: string) => {
    const c = d.cwiczenia.get(id);
    return c ? pelnaNazwa(c).slice(0, 200) : "Ćwiczenie";
  };
  const wiersz = (x: Partial<WierszPlanu>): WierszPlanu => ({ nazwa: "", serie: "", powt: "", ciezar: "", przerwa: "", uwagi: "", ...x });
  const rozgrzewka = (s.warmup_template_id && d.rozgrzewki.get(s.warmup_template_id)?.pozycje) || [];
  const nry = etykiety(s.pozycje.map((w) => w.superset_group));
  return parsujCwiczenia([
    ...(rozgrzewka.length ? [wiersz({ nazwa: "Rozgrzewka" })] : []),
    ...rozgrzewka.map((r) => wiersz({ nazwa: nazwa(r.exercise_id), powt: r.quantity ?? "", uwagi: [r.tempo && `tempo ${r.tempo}`, r.note].filter(Boolean).join(" · "), cw: r.exercise_id, nr: "•" })),
    ...(rozgrzewka.length && s.pozycje.length ? [wiersz({ nazwa: "Część główna" })] : []),
    ...s.pozycje.map((w, i) => {
      const cel = w.cele.find((c) => c.week_no === tydzien);
      const [a, b] = [cel?.reps_min ?? w.reps_min, cel?.reps_max ?? w.reps_max];
      const jednostka = w.unit === "reps" ? "" : w.unit === "seconds" ? " s" : " m";
      return wiersz({
        nazwa: nazwa(w.exercise_id),
        serie: String(cel?.sets ?? w.sets),
        powt: `${tekstZakresu(a, b)}${jednostka}${w.per_side ? " na stronę" : ""}`,
        ciezar: tekstCiezaru(w.load_unit, cel, d.maksima.get(w.exercise_id)),
        przerwa: tekstPrzerwy(w.rest_min_s, w.rest_max_s),
        uwagi: [w.tempo && `tempo ${w.tempo}`, w.note].filter(Boolean).join(" · "),
        cw: w.exercise_id,
        nr: nry[i],
      });
    }),
  ]);
}

export const nazwaTreningu = (program: string, sesja: string) => `${program} · ${sesja}`.slice(0, 120);
export const opisTreningu = (cel: string | null, tydzien: number, tygodni: number) => [`Tydzień ${tydzien} z ${tygodni}`, cel].filter(Boolean).join("\n");

/** Ćwiczenia w %, dla których zawodnik nie ma wpisanego maksimum. */
export const brakujaceMaksima = (sesje: Sesja[], maksima: Map<string, unknown>): string[] => [
  ...new Set(sesje.flatMap((s) => s.pozycje.filter((w) => w.load_unit === "procent" && w.cele.some((c) => c.target_pct !== null) && !maksima.has(w.exercise_id)).map((w) => w.exercise_id))),
];
