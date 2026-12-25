"use client";

import { useSyncExternalStore } from "react";
import { adresTreningu, doWyslania, moznaUsunac, poWyslaniu, type DaneZapisu, type OdpowiedzZapisu, type PaczkaTreningu, type WpisTelefonu } from "@/lib/silownia/trening";

// Serie wpisane na telefonie. Każda trafia najpierw tutaj, a potem na serwer; bez sieci czeka.
// Klucz zawiera identyfikator zawodnika, więc ktoś inny zalogowany na tym telefonie nie wyśle cudzych wpisów.

const PRZEDROSTEK = "pos-trening:1:";
export const kluczWpisu = (zawodnik: string, sesja: string, tydzien: number): string => `${PRZEDROSTEK}${zawodnik}:${sesja}:${tydzien}`;

const pamiec = new Map<string, string>(); // gdy przeglądarka nie pozwala zapisywać (np. pełna pamięć)
const sluchacze = new Set<() => void>();
const powiadom = () => sluchacze.forEach((f) => f());

function surowy(klucz: string): string | null {
  if (pamiec.has(klucz)) return pamiec.get(klucz)!;
  try {
    return localStorage.getItem(klucz);
  } catch {
    return null;
  }
}
function rozpakuj(t: string | null): WpisTelefonu | null {
  try {
    const w = t ? (JSON.parse(t) as WpisTelefonu) : null;
    return w && typeof w.serie === "object" ? w : null;
  } catch {
    return null;
  }
}
export const czytajWpis = (klucz: string): WpisTelefonu | null => rozpakuj(surowy(klucz));
export function zapiszWpis(klucz: string, w: WpisTelefonu | null): void {
  pamiec.delete(klucz);
  try {
    if (w) localStorage.setItem(klucz, JSON.stringify(w));
    else localStorage.removeItem(klucz);
  } catch {
    if (w) pamiec.set(klucz, JSON.stringify(w));
  }
  powiadom();
}

let ostatni: { t: string | null; w: WpisTelefonu | null } = { t: null, w: null };
/** Wpis z telefonu jako stan Reacta (null na serwerze i zanim zawodnik coś wpisze). */
export function useWpis(klucz: string): WpisTelefonu | null {
  const t = useSyncExternalStore(
    (f) => {
      sluchacze.add(f);
      window.addEventListener("storage", f);
      return () => {
        sluchacze.delete(f);
        window.removeEventListener("storage", f);
      };
    },
    () => surowy(klucz),
    () => null
  );
  if (ostatni.t !== t) ostatni = { t, w: rozpakuj(t) };
  return ostatni.w;
}

/* ------------------------------ Plan otwartego treningu ------------------------------ */

// Plan jednego, ostatnio otwartego treningu. Dzięki niemu ekran działa po odświeżeniu bez sieci.
const PLAN = "pos-trening-plan";
const doServiceWorkera = (wiadomosc: object) => void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage(wiadomosc)).catch(() => {});

export function zapamietajPlan(p: PaczkaTreningu): void {
  try {
    localStorage.setItem(PLAN, JSON.stringify(p));
    doServiceWorkera({ typ: "trening", sciezka: adresTreningu(p.sesja, p.tydzien) });
  } catch {}
}
export function zapomnijPlan(): void {
  try {
    if (localStorage.getItem(PLAN) === null) return;
    localStorage.removeItem(PLAN);
    doServiceWorkera({ typ: "trening-koniec" });
  } catch {}
}
export function zapamietanyPlan(): PaczkaTreningu | null {
  try {
    const p = JSON.parse(localStorage.getItem(PLAN) ?? "null") as PaczkaTreningu | null;
    return p && Array.isArray(p.pozycje) && p.zasady ? p : null;
  } catch {
    return null;
  }
}

/* ------------------------------ Wysyłka ------------------------------ */

export interface StanWysylki {
  stan: "gotowe" | "wysylam" | "siec" | "blad";
  tekst?: string;
}
let wysylka: StanWysylki = { stan: "gotowe" };
const GOTOWE: StanWysylki = { stan: "gotowe" };
const ustaw = (s: StanWysylki) => {
  wysylka = s;
  powiadom();
};
export const useWysylka = (): StanWysylki =>
  useSyncExternalStore(
    (f) => {
      sluchacze.add(f);
      return () => sluchacze.delete(f);
    },
    () => wysylka,
    () => GOTOWE
  );

/** Trening otwarty na ekranie: jego wpis usuwa ekran, gdy wczyta już dane z serwera. */
const otwarte = new Set<string>();
export function otworzWpis(klucz: string): () => void {
  otwarte.add(klucz);
  return () => void otwarte.delete(klucz);
}

function klucze(zawodnik: string): string[] {
  const p = `${PRZEDROSTEK}${zawodnik}:`;
  const l = [...pamiec.keys()];
  try {
    for (let i = 0; i < localStorage.length; i++) l.push(localStorage.key(i)!);
  } catch {}
  return [...new Set(l)].filter((k) => k.startsWith(p));
}

const DWA_DNI = 2 * 86_400_000;
/** true = wszystko wysłane, false = trzeba spróbować później */
async function wyslijJeden(zawodnik: string, klucz: string): Promise<boolean> {
  const w = czytajWpis(klucz);
  if (!w) return true;
  const paczka = doWyslania(w);
  if (!paczka) {
    if (!otwarte.has(klucz) && (moznaUsunac(w) || w.zamkniety || Date.now() - Date.parse(w.start) > DWA_DNI)) zapiszWpis(klucz, null);
    return true;
  }
  const [sesja, tydzien] = klucz.slice(`${PRZEDROSTEK}${zawodnik}:`.length).split(":");
  ustaw({ stan: "wysylam" });
  let odp: OdpowiedzZapisu;
  let status: number;
  try {
    const dane: DaneZapisu = { zawodnik, sesja, tydzien: Number(tydzien), start: w.start, ...paczka };
    const r = await fetch("/api/silownia/trening", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dane), signal: AbortSignal.timeout(15000) });
    status = r.status;
    // po wygaśnięciu logowania zamiast odpowiedzi przychodzi strona logowania
    if (r.redirected || !r.headers.get("content-type")?.includes("json")) {
      ustaw(status >= 500 ? { stan: "siec" } : { stan: "blad", tekst: "Zaloguj się ponownie, żeby wysłać wpisy. Nic nie zginęło, czekają w telefonie." });
      return false;
    }
    odp = (await r.json()) as OdpowiedzZapisu;
  } catch {
    ustaw({ stan: "siec" });
    return false;
  }
  const teraz = czytajWpis(klucz) ?? w;
  if (odp.ok) {
    let nowy = poWyslaniu(teraz, paczka, odp.czas ?? new Date().toISOString());
    if (odp.odrzucone?.length) {
      const serie = { ...nowy.serie };
      for (const o of odp.odrzucone) delete serie[`${o.pozycja}:${o.nr}`];
      nowy = { ...nowy, serie };
    }
    zapiszWpis(klucz, !otwarte.has(klucz) && moznaUsunac(nowy) ? null : nowy);
    ustaw(odp.odrzucone?.length ? { stan: "blad", tekst: `Seria ${odp.odrzucone[0].nr} nie zapisała się: ${odp.odrzucone[0].powod}` } : { stan: "gotowe" });
    return !doWyslania(nowy);
  }
  if (odp.zamkniety || status === 422) {
    zapiszWpis(klucz, { ...teraz, zamkniety: true });
    ustaw({ stan: "blad", tekst: odp.blad ?? "Serwer nie przyjął wpisów." });
    return true;
  }
  ustaw(status >= 500 ? { stan: "siec" } : { stan: "blad", tekst: odp.blad ?? "Nie udało się wysłać wpisów." });
  return false;
}

let trwa: Promise<boolean> | null = null;
let jeszcze = false;
/** Wysyła wszystkie czekające wpisy tej osoby. Naraz działa jedna wysyłka, żeby starsza nie nadpisała nowszej. */
export function wyslijWpisy(zawodnik: string): Promise<boolean> {
  if (trwa) {
    jeszcze = true;
    return trwa;
  }
  trwa = (async () => {
    let ok = true;
    do {
      jeszcze = false;
      ok = true;
      for (const k of klucze(zawodnik)) ok = (await wyslijJeden(zawodnik, k)) && ok;
    } while (jeszcze);
    return ok;
  })().finally(() => (trwa = null));
  return trwa;
}
