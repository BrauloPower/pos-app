"use client";

import { useEffect, useRef, useState } from "react";
import { zegar } from "@/lib/silownia/trening";

export interface Przerwa {
  /** czas startu w ms */
  od: number;
  min: number;
  maks: number;
  dalej: string;
}

let dzwiek: AudioContext | null = null;
/** iPhone pozwala na dźwięk dopiero po dotknięciu ekranu, więc przygotowujemy go przy zaznaczeniu serii. */
export function przygotujDzwiek() {
  try {
    dzwiek ??= new AudioContext();
    if (dzwiek.state === "suspended") void dzwiek.resume();
  } catch {}
}
function sygnal() {
  navigator.vibrate?.([200, 100, 200]);
  if (!dzwiek || dzwiek.state !== "running") return;
  for (const opoznienie of [0, 0.3]) {
    const o = dzwiek.createOscillator();
    const g = dzwiek.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.25, dzwiek.currentTime + opoznienie);
    g.gain.exponentialRampToValueAtTime(0.001, dzwiek.currentTime + opoznienie + 0.22);
    o.connect(g).connect(dzwiek.destination);
    o.start(dzwiek.currentTime + opoznienie);
    o.stop(dzwiek.currentTime + opoznienie + 0.25);
  }
}

/** Odliczanie nad dolnym menu. Liczy od zapisanej godziny, więc po powrocie do aplikacji pokazuje właściwy czas. */
export function LicznikPrzerwy({ przerwa, zmien }: { przerwa: Przerwa; zmien: (p: Przerwa | null) => void }) {
  const [teraz, setTeraz] = useState(() => Date.now());
  const zagrane = useRef(false);
  const minelo = Math.max(0, (teraz - przerwa.od) / 1000);
  const doMin = Math.ceil(przerwa.min - minelo);
  const doMaks = Math.ceil(przerwa.maks - minelo);

  useEffect(() => {
    const t = setInterval(() => setTeraz(Date.now()), 250);
    // ekran nie gaśnie w czasie przerwy (tam, gdzie telefon na to pozwala)
    let blokada: WakeLockSentinel | null = null;
    let koniec = false;
    navigator.wakeLock?.request("screen").then((b) => (koniec ? void b.release() : (blokada = b))).catch(() => {});
    return () => {
      koniec = true;
      clearInterval(t);
      void blokada?.release();
    };
  }, []);
  useEffect(() => {
    if (doMin > 0) zagrane.current = false;
    else if (!zagrane.current) {
      zagrane.current = true;
      if (doMin > -3) sygnal(); // nie po powrocie z dłuższej przerwy
    }
  }, [doMin]);
  // po przerwie pasek sam znika
  useEffect(() => {
    if (doMaks < -20) zmien(null);
  }, [doMaks, zmien]);

  const gotowe = doMin <= 0;
  return (
    <div
      role="timer"
      aria-label="Przerwa"
      className={`fixed inset-x-3 bottom-[calc(max(12px,env(safe-area-inset-bottom))+66px)] z-20 mx-auto flex max-w-md items-center gap-3 overflow-hidden rounded-xl p-2 pl-4 shadow-karta backdrop-blur-xl ${gotowe ? "bg-[#12543f]/95" : "bg-panel/95"}`}
    >
      {!gotowe && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 origin-left bg-akcent" style={{ transform: `scaleX(${Math.max(0, 1 - minelo / przerwa.min)})` }} />}
      <span className="min-w-[4.2rem] font-mono text-[26px] leading-none font-bold">{gotowe ? (doMaks > 0 ? zegar(doMaks) : "Start") : zegar(doMin)}</span>
      <span className="min-w-0 flex-1 text-[12px] leading-tight text-szary">
        <b className="block text-atrament">{gotowe ? (doMaks > 0 ? "Możesz zaczynać" : "Koniec przerwy") : "Przerwa"}</b>
        <span className="block truncate">{przerwa.dalej}</span>
      </span>
      <button type="button" className="przycisk-jasny px-3" onClick={() => zmien({ ...przerwa, min: Math.max(przerwa.min, minelo) + 30, maks: Math.max(przerwa.maks, minelo) + 30 })}>
        +30 s
      </button>
      <button type="button" className="przycisk px-3" onClick={() => zmien(null)}>
        {gotowe ? "Zamknij" : "Pomiń"}
      </button>
    </div>
  );
}
