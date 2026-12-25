// Trening siłowy zawodnika: plan sesji, wpisane serie i kolejka zmian do wysłania.
// Bez zależności od serwera, bo ten sam kod działa w telefonie.
import type { Cwiczenie } from "./cwiczenia";
import { czytajLiczbe, liczba, normalizujGrupy, tekstPrzerwy, tekstZakresu, type Jednostka } from "./programy";

export interface Wynik {
  /** numer serii od 1 */
  nr: number;
  /** wykonane ćwiczenie: zaplanowane albo łatwiejszy wariant */
  cw: string;
  ciezar: number | null;
  /** powtórzenia, sekundy albo metry – zależnie od jednostki w planie */
  ile: number | null;
}
export interface PozycjaTreningu {
  id: string;
  nr: string;
  grupa: number | null;
  cw: string;
  serie: number;
  od: number;
  doo: number;
  unit: Jednostka;
  na_strone: boolean;
  tempo: string | null;
  przerwa: [number | null, number | null];
  uwaga: string | null;
  rpe: number | null;
  /** ciężar od trenera w kg (także przeliczony z procentu maksimum) */
  ciezar: number | null;
  procent: number | null;
}
export interface PaczkaTreningu {
  zawodnik: string;
  sesja: string;
  tydzien: number;
  tygodni: number;
  program: string;
  nazwa: string;
  cel: string | null;
  pozycje: PozycjaTreningu[];
  rozgrzewka: { cw: string; ilosc: string; tempo: string | null; uwaga: string | null }[];
  cwiczenia: Cwiczenie[];
  /** ostatni wcześniejszy trening z danym ćwiczeniem */
  poprzednie: Record<string, { dzien: string; serie: Wynik[] }>;
  wpis: { zakonczony: boolean; otwarty: boolean; start: string; serie: Record<string, Wynik[]> } | null;
  /** zasady podpowiedzi ciężaru z Ustawień */
  zasady: ZasadyProgresji;
  /** czas serwera przy odczycie; po nim telefon poznaje, które wpisy strona już zawiera */
  wczytano: string;
}

export interface ZasadyProgresji {
  /** o ile kg rośnie ciężar po dojściu do górnej granicy powtórzeń */
  gorna: number;
  dolna: number;
  /** ile powtórzeń w zapasie przy pierwszym doborze ciężaru */
  zapas: number;
}
export const ZASADY_DOMYSLNE: ZasadyProgresji = { gorna: 1.25, dolna: 2.5, zapas: 3 };
export const zasadyProgresji = (u?: { krok_gorna?: number; krok_dolna?: number; zapas?: number }): ZasadyProgresji => ({
  gorna: u?.krok_gorna ?? ZASADY_DOMYSLNE.gorna,
  dolna: u?.krok_dolna ?? ZASADY_DOMYSLNE.dolna,
  zapas: u?.zapas ?? ZASADY_DOMYSLNE.zapas,
});

export const adresTreningu = (sesja: string, tydzien: number): string => `/zawodnik/silownia/${sesja}/${tydzien}`;
export const kluczSesji = (sesja: string, tydzien: number): string => `${sesja}:${tydzien}`;
export const MAKS_SERII = 50; // tyle przyjmuje baza

/* ------------------------------ Wiersze programu ------------------------------ */

/**
 * Wiersze do pokazania. Gdy trener zmienił ćwiczenie w trakcie treningu, zostaje wersja,
 * w której zawodnik wpisał już serie, a nowa pojawi się w następnym tygodniu.
 */
export function wierszeTreningu<T extends { id: string; position: number; retired_at: string | null; replaces_id: string | null; superset_group: number | null }>(wiersze: T[], zSeriami: Set<string>): (T & { grupa: number | null })[] {
  const zostaja = wiersze.filter((w) => (w.retired_at ? zSeriami.has(w.id) : !(w.replaces_id && zSeriami.has(w.replaces_id) && !zSeriami.has(w.id))));
  return normalizujGrupy(zostaja.sort((a, b) => a.position - b.position).map((w) => ({ ...w, grupa: w.superset_group })));
}

/** Bloki: pojedyncze ćwiczenie albo cała superseria. */
export function bloki(pozycje: PozycjaTreningu[]): PozycjaTreningu[][] {
  const wynik: PozycjaTreningu[][] = [];
  for (const p of pozycje) {
    const ost = wynik.at(-1);
    if (ost && p.grupa !== null && ost[0].grupa === p.grupa) ost.push(p);
    else wynik.push([p]);
  }
  return wynik;
}

/* ------------------------------ Stan w telefonie ------------------------------ */

export interface PoleSerii {
  /** puste = zawodnik jeszcze nie zmienił, więc pokazujemy podpowiedź */
  ciezar?: string;
  ile?: string;
  gotowa?: boolean;
  cw?: string;
}
export interface StanTreningu {
  start: string | null;
  zakonczony: boolean;
  rozgrzewka: boolean[];
  /** wybrany wariant ćwiczenia, jeśli inny niż w planie */
  wariant: Record<string, string>;
  /** serie ponad plan */
  dodatkowe: Record<string, number>;
  serie: Record<string, PoleSerii[]>;
}

export function stanZWpisu(p: PaczkaTreningu): StanTreningu {
  const s: StanTreningu = { start: p.wpis?.start ?? null, zakonczony: p.wpis?.zakonczony ?? false, rozgrzewka: [], wariant: {}, dodatkowe: {}, serie: {} };
  for (const w of p.pozycje) {
    const wpisane = p.wpis?.serie[w.id] ?? [];
    if (!wpisane.length) continue;
    const lista: PoleSerii[] = [];
    for (const x of wpisane) lista[x.nr - 1] = { ciezar: x.ciezar === null ? "" : liczba(x.ciezar), ile: x.ile === null ? "" : liczba(x.ile), gotowa: true, cw: x.cw };
    s.serie[w.id] = Array.from(lista, (x) => x ?? {});
    s.dodatkowe[w.id] = Math.max(0, lista.length - w.serie);
    const ostatnia = wpisane.reduce((a, b) => (b.nr > a.nr ? b : a));
    if (ostatnia.cw !== w.cw) s.wariant[w.id] = ostatnia.cw;
  }
  return s;
}

export const cwiczenieTeraz = (s: StanTreningu, w: PozycjaTreningu): string => s.wariant[w.id] ?? w.cw;
export const ileSerii = (s: StanTreningu, w: PozycjaTreningu): number => Math.min(MAKS_SERII, w.serie + (s.dodatkowe[w.id] ?? 0));

/** Od czego zaczyna pierwsza seria: ciężar trenera, a bez niego wynik z poprzedniego treningu. */
export function punktStartu(p: PaczkaTreningu, w: PozycjaTreningu, cw: string): { ciezar: number | null; ile: number } {
  const ost = p.poprzednie[cw]?.serie[0];
  const ile = ost?.ile ?? w.od;
  return { ciezar: (cw === w.cw ? w.ciezar : null) ?? ost?.ciezar ?? null, ile: Math.min(w.doo, Math.max(w.od, ile)) };
}

/**
 * Podpowiedź na ten trening: co trening o jedno powtórzenie więcej, a po dojściu do górnej granicy
 * powrót do dolnej i większy ciężar. Ciężar wpisany przez trenera ma pierwszeństwo, wtedy nie podpowiadamy.
 */
export function podpowiedzCiezaru(p: PaczkaTreningu, w: PozycjaTreningu, cw: string): { ciezar: number | null; ile: number; opis: string } | { pierwszy: true; opis: string } | null {
  const grupa = p.cwiczenia.find((c) => c.id === cw)?.progression_group ?? "brak";
  if (grupa === "brak" || w.unit !== "reps" || (cw === w.cw && (w.ciezar !== null || w.procent !== null))) return null;
  const ost = p.poprzednie[cw]?.serie ?? [];
  if (!ost.length) return { pierwszy: true, opis: `Dobierz ciężar tak, żeby po serii zostały ${p.zasady.zapas} powtórzenia w zapasie.` };
  // liczą się serie z planu; najsłabsza z nich mówi, czy można iść dalej
  const robocze = ost.slice(0, w.serie);
  const ciezar = robocze.reduce<number | null>((m, x) => (x.ciezar === null ? m : Math.max(m ?? 0, x.ciezar)), null);
  const najmniej = Math.min(...robocze.map((x) => (x.ciezar === ciezar ? (x.ile ?? 0) : 0)));
  if (robocze.length < w.serie || najmniej < w.od) return { ciezar, ile: w.od, opis: "Ten sam ciężar, najpierw wszystkie serie z planu." };
  if (najmniej < w.doo) return { ciezar, ile: najmniej + 1, opis: "Ten sam ciężar, jedno powtórzenie więcej." };
  if (ciezar === null) return { ciezar, ile: w.doo, opis: "Górna granica powtórzeń. Spróbuj z dodatkowym ciężarem." };
  const krok = grupa === "gorna" ? p.zasady.gorna : p.zasady.dolna;
  return { ciezar: ciezar + krok, ile: w.od, opis: `Górna granica zrobiona, więc ${liczba(krok)} kg więcej.` };
}

/** Wartości w polach serii: wpisane, z poprzedniej serii albo podpowiedziane. */
export function poleSerii(p: PaczkaTreningu, s: StanTreningu, w: PozycjaTreningu, i: number): { ciezar: string; ile: string; gotowa: boolean } {
  const lista = s.serie[w.id] ?? [];
  const cw = cwiczenieTeraz(s, w);
  const x = lista[i] ?? {};
  let ciezar = x.ciezar;
  // ciężar przechodzi z wcześniejszej serii tego samego ćwiczenia
  for (let j = i - 1; ciezar === undefined && j >= 0; j--) if ((lista[j]?.cw ?? cw) === cw) ciezar = lista[j]?.ciezar;
  const start = punktStartu(p, w, cw);
  return { ciezar: ciezar ?? (start.ciezar === null ? "" : liczba(start.ciezar)), ile: x.ile ?? String(start.ile), gotowa: !!x.gotowa };
}

/** Kolejność wykonywania: w superserii seria 1 z 2a, seria 1 z 2b, potem seria 2 z 2a… */
export function kolejnoscSerii(s: StanTreningu, pozycje: PozycjaTreningu[]): { pozycja: PozycjaTreningu; i: number; ostatniaWRundzie: boolean }[] {
  return bloki(pozycje).flatMap((b) => {
    const rund = Math.max(...b.map((w) => ileSerii(s, w)));
    return Array.from({ length: rund }, (_, i) => b.filter((w) => i < ileSerii(s, w)).map((pozycja, k, l) => ({ pozycja, i, ostatniaWRundzie: k === l.length - 1 }))).flat();
  });
}

/** Pierwsza niezrobiona seria po wskazanej, a gdy dalej wszystko gotowe – pierwsza pominięta. */
export function nastepnaSeria(s: StanTreningu, pozycje: PozycjaTreningu[], po?: { pozycja: string; i: number }): { pozycja: string; i: number } | null {
  const l = kolejnoscSerii(s, pozycje);
  const od = po ? l.findIndex((x) => x.pozycja.id === po.pozycja && x.i === po.i) + 1 : 0;
  const wolna = (x: (typeof l)[number]) => !s.serie[x.pozycja.id]?.[x.i]?.gotowa;
  const n = l.slice(od).find(wolna) ?? l.slice(0, od).find(wolna);
  return n ? { pozycja: n.pozycja.id, i: n.i } : null;
}

/**
 * Przerwa po serii. W superserii odpoczywa się po ostatnim ćwiczeniu rundy; po wcześniejszych tylko wtedy,
 * gdy trener wpisał przerwę także przy nich (np. 180 s między przysiadem a skokami).
 */
export function przerwaPo(s: StanTreningu, pozycje: PozycjaTreningu[], pozycja: string, i: number): { min: number; maks: number } | null {
  if (!nastepnaSeria(s, pozycje, { pozycja, i })) return null; // to była ostatnia seria treningu
  const [min, maks] = pozycje.find((w) => w.id === pozycja)?.przerwa ?? [null, null];
  return min ? { min, maks: maks ?? min } : null;
}

export function podsumowanie(s: StanTreningu, pozycje: PozycjaTreningu[]): { gotowe: number; plan: number; zostalo: number } {
  let gotowe = 0;
  let zostalo = 0;
  for (const w of pozycje) {
    const l = s.serie[w.id] ?? [];
    gotowe += l.filter((x) => x?.gotowa).length;
    for (let i = 0; i < w.serie; i++) if (!l[i]?.gotowa) zostalo++;
  }
  return { gotowe, plan: pozycje.reduce((a, w) => a + w.serie, 0), zostalo };
}

/* ------------------------------ Wysyłka ------------------------------ */

export interface ZmianaSerii {
  pozycja: string;
  nr: number;
  /** null = seria cofnięta */
  wynik: { cw: string; ciezar: number | null; ile: number } | null;
}
export interface DaneZapisu {
  zawodnik: string;
  sesja: string;
  tydzien: number;
  start: string;
  zakonczony?: boolean;
  zmiany: ZmianaSerii[];
}
export interface OdpowiedzZapisu {
  ok?: true;
  /** czas serwera */
  czas?: string;
  blad?: string;
  /** minął czas na poprawki */
  zamkniety?: boolean;
  odrzucone?: { pozycja: string; nr: number; powod: string }[];
}

/** Sprawdza pola serii. Pusty ciężar jest dozwolony (ćwiczenie z masą ciała). */
export function czytajSerie(pole: { ciezar: string; ile: string }, unit: Jednostka): { ciezar: number | null; ile: number } | { blad: "ciezar" | "ile" } {
  const ciezar = czytajLiczbe(pole.ciezar, 0, 1000);
  if (ciezar === undefined) return { blad: "ciezar" };
  const ile = czytajLiczbe(pole.ile.trim(), 0, 10000);
  if (ile === null || ile === undefined || (unit !== "meters" && ile % 1)) return { blad: "ile" };
  return { ciezar, ile };
}

/* ------------------------------ Wpisy zapisane w telefonie ------------------------------ */

export interface WpisTelefonu {
  start: string;
  rozgrzewka: boolean[];
  /** klucz „pozycja:numer serii”; `wyslano` = czas serwera, null = czeka na wysłanie */
  serie: Record<string, { zmiana: ZmianaSerii; wyslano: string | null }>;
  zakonczony: { wartosc: boolean; wyslano: string | null } | null;
  /** serwer nie przyjmie już wpisów (minął czas) */
  zamkniety?: boolean;
}
export const pustyWpis = (start: string): WpisTelefonu => ({ start, rozgrzewka: [], serie: {}, zakonczony: null });
const kluczSerii = (z: { pozycja: string; nr: number }) => `${z.pozycja}:${z.nr}`;

export const dopiszSerie = (w: WpisTelefonu, zmiana: ZmianaSerii): WpisTelefonu => ({ ...w, serie: { ...w.serie, [kluczSerii(zmiana)]: { zmiana, wyslano: null } } });

export function doWyslania(w: WpisTelefonu): { zmiany: ZmianaSerii[]; zakonczony?: boolean } | null {
  if (w.zamkniety) return null;
  const zmiany = Object.values(w.serie).filter((x) => !x.wyslano).map((x) => x.zmiana);
  const zakonczony = w.zakonczony && !w.zakonczony.wyslano ? w.zakonczony.wartosc : undefined;
  return zmiany.length || zakonczony !== undefined ? { zmiany, zakonczony } : null;
}
export const ileCzeka = (w: WpisTelefonu | null): number => (w && doWyslania(w)?.zmiany.length) || 0;

/** Po odpowiedzi serwera: oznacza tylko to, co faktycznie poszło; zmiany wpisane w międzyczasie czekają dalej. */
export function poWyslaniu(w: WpisTelefonu, wyslane: { zmiany: ZmianaSerii[]; zakonczony?: boolean }, czas: string): WpisTelefonu {
  const serie = { ...w.serie };
  for (const z of wyslane.zmiany) {
    const k = kluczSerii(z);
    if (serie[k] && JSON.stringify(serie[k].zmiana) === JSON.stringify(z)) serie[k] = { ...serie[k], wyslano: czas };
  }
  return { ...w, serie, zakonczony: w.zakonczony && w.zakonczony.wartosc === wyslane.zakonczony ? { ...w.zakonczony, wyslano: czas } : w.zakonczony };
}
/** Zakończony i wysłany w całości – telefon nie musi już niczego pamiętać. */
export const moznaUsunac = (w: WpisTelefonu): boolean => !!w.zakonczony?.wartosc && !doWyslania(w);

/** Nakłada wpisy z telefonu na stan ze strony. Pomija te, które strona już zawiera, bo mogły zmienić się na innym urządzeniu. */
export function stanTreningu(p: PaczkaTreningu, w: WpisTelefonu | null): StanTreningu {
  const s = stanZWpisu(p);
  if (!w) return s;
  const nowsze = (wyslano: string | null) => !wyslano || wyslano > p.wczytano;
  s.start ??= w.start;
  s.rozgrzewka = w.rozgrzewka;
  for (const { zmiana, wyslano } of Object.values(w.serie)) {
    const poz = p.pozycje.find((x) => x.id === zmiana.pozycja);
    if (!poz || !nowsze(wyslano)) continue;
    const l = [...(s.serie[poz.id] ?? [])];
    const x = zmiana.wynik;
    while (l.length < zmiana.nr) l.push({});
    l[zmiana.nr - 1] = x ? { ciezar: x.ciezar === null ? "" : liczba(x.ciezar), ile: liczba(x.ile), gotowa: true, cw: x.cw } : {};
    s.serie[poz.id] = l;
    s.dodatkowe[poz.id] = Math.max(s.dodatkowe[poz.id] ?? 0, l.length - poz.serie, 0);
  }
  for (const w2 of p.pozycje) {
    const ost = (s.serie[w2.id] ?? []).filter((x) => x.gotowa).at(-1)?.cw;
    if (ost && ost !== w2.cw) s.wariant[w2.id] = ost;
    else delete s.wariant[w2.id];
  }
  if (w.zakonczony && nowsze(w.zakonczony.wyslano)) s.zakonczony = w.zakonczony.wartosc;
  return s;
}

/* ------------------------------ Teksty ------------------------------ */

const SKROT: Record<Jednostka, string> = { reps: "", seconds: " s", meters: " m" };
export const planSerii = (w: PozycjaTreningu): string => `${w.serie} × ${tekstZakresu(w.od, w.doo)}${SKROT[w.unit]}${w.na_strone ? " na stronę" : ""}`;
export const szczegolyPlanu = (w: PozycjaTreningu): string =>
  [
    w.procent !== null && `${liczba(w.procent)}%${w.ciezar !== null ? ` = ${liczba(w.ciezar)} kg` : " maksimum"}`,
    w.procent === null && w.ciezar !== null && `${liczba(w.ciezar)} kg`,
    w.rpe !== null && `RPE ${liczba(w.rpe)}`,
    w.przerwa[0] !== null && `przerwa ${tekstPrzerwy(w.przerwa[0], w.przerwa[1])}`,
  ]
    .filter(Boolean)
    .join(" · ");

export const tekstWyniku = (x: Pick<Wynik, "ciezar" | "ile">, unit: Jednostka): string =>
  x.ciezar !== null ? `${liczba(x.ciezar)} kg × ${x.ile === null ? "–" : `${liczba(x.ile)}${SKROT[unit]}`}` : `${x.ile === null ? "–" : liczba(x.ile)}${SKROT[unit] || " powt."}`;

/** „3011” → fazy ruchu słowami */
export function opisTempa(t: string): string {
  const [a, b, c, d] = t.split("").map((x) => (x === "X" ? "jak najszybciej" : x === "0" ? "bez pauzy" : `${x} s`));
  const ruch = (x: string) => (x === "bez pauzy" ? "płynnie" : x);
  return `Opuszczanie: ${ruch(a)}. Na dole: ${b}. Podnoszenie: ${ruch(c)}. Na górze: ${d}.`;
}
export const zegar = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
