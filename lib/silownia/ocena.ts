// Ocena treningu siłowego: samopoczucie, RPE, uwaga i rozmowa z trenerem pod treningiem.
import { MAKS_KOMENTARZ } from "@/lib/ocena";

export interface OcenaSesji {
  /** przed treningiem, 1–10 (10 = najlepsze) */
  samopoczucie: number | null;
  /** odczuwany wysiłek, 1–10 */
  rpe: number | null;
  uwaga: string | null;
}
export interface OdpowiedzWpisu {
  id: number;
  autor: string;
  odZawodnika: boolean;
  tresc: string;
  /** gotowy opis, np. „25 gru, 17:40” */
  kiedy: string;
}
/** Ocena i stan rozmowy przy wykonanym treningu u trenera. */
export interface UwagiSesji {
  wpis: string;
  ocena: OcenaSesji;
  /** ile jest wypowiedzi pod treningiem */
  odpowiedzi: number;
  /** zawodnik napisał, a trener jeszcze nie odpisał */
  czeka: boolean;
}
export interface RozmowaTreningu {
  ocena: OcenaSesji;
  odpowiedzi: OdpowiedzWpisu[];
  czeka: boolean;
}
export interface UwagaDoOdpowiedzi extends RozmowaTreningu {
  wpis: string;
  zawodnik: string;
  program: string;
  trening: string;
  dzien: string;
}
export type ZgodaOceny = "jest" | "stara" | "brak";
/** Ocena na ekranie zawodnika. Nie trafia do pamięci telefonu, bo to dane o zdrowiu. */
export interface DaneOceny {
  wpis: string;
  ocena: OcenaSesji;
  odpowiedzi: OdpowiedzWpisu[];
  /** czy można jeszcze zmienić ocenę */
  otwarta: boolean;
  nieprzeczytane: boolean;
  zgoda: ZgodaOceny;
}

export const MAKS_UWAGA = MAKS_KOMENTARZ;
/** Skala RPE trenera motorycznego: opis i powtórzenia w zapasie. */
const RPE = [
  "całkowity odpoczynek",
  "wyjątkowo łatwo",
  "bardzo łatwo",
  "łatwo",
  "umiarkowanie, 4–6 powtórzeń w zapasie",
  "trochę trudno",
  "trudno, 3 powtórzenia w zapasie",
  "bardzo trudno, 2 powtórzenia w zapasie",
  "wyjątkowo trudno, 1 powtórzenie w zapasie",
  "upadek mięśniowy, maksymalny wysiłek",
];
export const opisRpe = (x: number | null): string => (x === null ? "" : (RPE[Math.round(x) - 1] ?? ""));

export const jestOcena = (o: OcenaSesji | null | undefined): o is OcenaSesji => !!o && (o.samopoczucie !== null || o.rpe !== null || !!o.uwaga);
/** Słabe samopoczucie albo upadek mięśniowy – wyróżniane u trenera. RPE 9 bywa w planie siły, więc nie jest ostrzeżeniem. */
export const zlaSesja = (o: OcenaSesji | null | undefined): boolean => (o?.samopoczucie ?? 10) <= 4 || (o?.rpe ?? 0) >= 10;
export const skrotOceny = (o: OcenaSesji | null | undefined): string => [o?.samopoczucie ? `samopoczucie ${o.samopoczucie}` : "", o?.rpe ? `RPE ${String(o.rpe).replace(".", ",")}` : ""].filter(Boolean).join(" · ");

export const ocenaZWpisu = (w: { feeling?: unknown; rpe?: unknown; athlete_note?: unknown }): OcenaSesji => {
  const n = (x: unknown) => (x === null || x === undefined ? null : Number(x));
  return { samopoczucie: n(w.feeling), rpe: n(w.rpe), uwaga: (w.athlete_note as string | null | undefined) ?? null };
};

/** Sprawdza formularz oceny. Zwraca kolumny do zapisu albo komunikat błędu. */
export function czytajOceneSesji(d: { samopoczucie?: unknown; rpe?: unknown; uwaga?: unknown }): { feeling: number | null; rpe: number | null; athlete_note: string | null } | { blad: string } {
  const skala = (x: unknown) => (x === null || x === undefined || x === "" ? null : Number(x));
  const [feeling, rpe] = [skala(d.samopoczucie), skala(d.rpe)];
  for (const x of [feeling, rpe]) if (x !== null && !(Number.isInteger(x) && x >= 1 && x <= 10)) return { blad: "Wybierz wartość od 1 do 10." };
  const athlete_note = String(d.uwaga ?? "").trim().slice(0, MAKS_UWAGA) || null;
  if (feeling === null && rpe === null && !athlete_note) return { blad: "Zaznacz ocenę albo napisz uwagę." };
  return { feeling, rpe, athlete_note };
}

/** Dzieli tekst na zwykłe fragmenty i adresy stron (tylko http i https). */
export function podzielLinki(t: string): { tekst: string; adres?: string }[] {
  const w: { tekst: string; adres?: string }[] = [];
  let od = 0;
  for (const m of t.matchAll(/https?:\/\/[^\s<>"„”]+/gi)) {
    const adres = m[0].replace(/[.,;:!?)\]}'’]+$/, "");
    if (!URL.canParse(adres)) continue;
    if (m.index > od) w.push({ tekst: t.slice(od, m.index) });
    w.push({ tekst: adres, adres });
    od = m.index + adres.length;
  }
  if (od < t.length) w.push({ tekst: t.slice(od) });
  return w;
}

/* ------------------------------ Co czeka na przeczytanie ------------------------------ */

export interface SladRozmowy {
  zawodnik: string;
  /** kiedy zawodnik napisał uwagę */
  uwaga: string | null;
  wpisy: { autor: string; kiedy: string }[];
  /** do kiedy ta osoba przeczytała rozmowę */
  przeczytane: string | null;
}
const najpozniej = (t: (string | null)[]) => Math.max(0, ...t.map((x) => (x ? Date.parse(x) : 0)));
/** Zawodnik napisał coś, na co żaden trener nie odpisał i czego ten trener nie oznaczył jako przeczytane. */
export function czekaNaTrenera(s: SladRozmowy): boolean {
  const zawodnika = najpozniej([s.uwaga, ...s.wpisy.filter((x) => x.autor === s.zawodnik).map((x) => x.kiedy)]);
  const trenera = najpozniej(s.wpisy.filter((x) => x.autor !== s.zawodnik).map((x) => x.kiedy));
  return zawodnika > 0 && zawodnika > trenera && zawodnika > najpozniej([s.przeczytane]);
}
/** Trener odpisał, a zawodnik jeszcze tego nie otworzył. */
export const czekaNaZawodnika = (s: SladRozmowy): boolean => {
  const trenera = najpozniej(s.wpisy.filter((x) => x.autor !== s.zawodnik).map((x) => x.kiedy));
  return trenera > 0 && trenera > najpozniej([s.przeczytane]);
};
