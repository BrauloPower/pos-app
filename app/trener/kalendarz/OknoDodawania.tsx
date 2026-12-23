"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { Zawody, type WpisZawodow } from "@/components/plan/Zawody";
import type { KomentarzDnia } from "@/lib/plan/kalendarz";
import { usunKomentarz, wyslijZawodnikowi, zapiszKomentarz } from "./actions";

export type CoDodac = "zawody" | "komentarz" | "wiadomosc";
export interface Dodawanie {
  co: CoDodac;
  dzien: string;
  komentarz?: KomentarzDnia; // edycja istniejącego
}

const ZAKLADKI: [CoDodac, string][] = [
  ["zawody", "Zawody"],
  ["komentarz", "Komentarz"],
  ["wiadomosc", "Wiadomość"],
];

/** Otwierane znakiem „+”: zawody, komentarz do dnia albo wiadomość do zawodnika. */
export function OknoDodawania({ d, zawodnik, zawody, zmien, zamknij, poZmianie }: { d: Dodawanie; zawodnik: { id: string; nazwa: string }; zawody: WpisZawodow[]; zmien: (d: Dodawanie) => void; zamknij: () => void; poZmianie: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={zamknij} onKeyDown={(e) => e.key === "Escape" && zamknij()}>
      <div className="flex h-full w-full max-w-lg flex-col gap-3 overflow-y-auto bg-panel p-3 shadow-2xl sm:p-4" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`Dodaj: ${zawodnik.nazwa}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="naglowek">{zawodnik.nazwa}</h2>
          <button type="button" className="przycisk-jasny min-h-8 px-3" onClick={zamknij}>Zamknij</button>
        </div>
        <div role="group" aria-label="Co dodać" className="flex gap-1">
          {ZAKLADKI.map(([k, nazwa]) => (
            <button key={k} type="button" aria-pressed={d.co === k} className={`min-h-8 px-3 ${d.co === k ? "przycisk" : "przycisk-jasny"}`} onClick={() => zmien({ co: k, dzien: d.dzien })}>{nazwa}</button>
          ))}
        </div>
        {d.co === "zawody" && <Zawody zawodnikId={zawodnik.id} rola="trener" zawody={zawody} dzien={d.dzien} poZmianie={poZmianie} />}
        {d.co === "komentarz" && <Komentarz key={d.komentarz?.id ?? "nowy"} d={d} zawodnikId={zawodnik.id} gotowe={() => { poZmianie(); zamknij(); }} />}
        {d.co === "wiadomosc" && <Wiadomosc zawodnikId={zawodnik.id} />}
      </div>
    </div>
  );
}

function Komentarz({ d, zawodnikId, gotowe }: { d: Dodawanie; zawodnikId: string; gotowe: () => void }) {
  const [dzien, setDzien] = useState(d.komentarz?.day ?? d.dzien);
  const [tresc, setTresc] = useState(d.komentarz?.content ?? "");
  const [widoczny, setWidoczny] = useState(d.komentarz?.visible ?? true);
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  const wykonaj = (f: () => Promise<{ blad?: string }>) =>
    start(async () => {
      const w = await f();
      if (w.blad) setBlad(w.blad);
      else gotowe();
    });
  return (
    <section className="karta flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="etykieta">Dzień</span>
        <input type="date" className="pole" value={dzien} onChange={(e) => setDzien(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="etykieta">Komentarz</span>
        <textarea className="pole min-h-28" maxLength={2000} value={tresc} onChange={(e) => setTresc(e.target.value)} placeholder="np. Wyjazd służbowy, trening dopiero wieczorem" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={widoczny} onChange={(e) => setWidoczny(e.target.checked)} />
        Zawodnik widzi ten komentarz w swoim planie
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="przycisk" disabled={trwa || !tresc.trim() || !dzien} onClick={() => wykonaj(() => zapiszKomentarz({ id: d.komentarz?.id, athlete_id: zawodnikId, day: dzien, content: tresc, visible: widoczny }))}>
          {trwa ? "Zapisuję…" : "Zapisz"}
        </button>
        {d.komentarz && (
          <button type="button" className="text-sm font-bold text-ostrzezenie" disabled={trwa} onClick={() => confirm("Usunąć komentarz?") && wykonaj(() => usunKomentarz(d.komentarz!.id))}>usuń</button>
        )}
      </div>
      {blad && <Komunikat rodzaj="blad">{blad}</Komunikat>}
    </section>
  );
}

function Wiadomosc({ zawodnikId }: { zawodnikId: string }) {
  const [tresc, setTresc] = useState("");
  const [stan, setStan] = useState<{ rozmowa?: string; blad?: string }>({});
  const [trwa, start] = useTransition();
  return (
    <section className="karta flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="etykieta">Wiadomość na czacie</span>
        <textarea className="pole min-h-28" maxLength={4000} value={tresc} onChange={(e) => { setTresc(e.target.value); setStan({}); }} />
      </label>
      <button
        type="button"
        className="przycisk self-start"
        disabled={trwa || !tresc.trim()}
        onClick={() =>
          start(async () => {
            const w = await wyslijZawodnikowi(zawodnikId, tresc);
            setStan(w);
            if (w.rozmowa) setTresc("");
          })
        }
      >
        {trwa ? "Wysyłam…" : "Wyślij"}
      </button>
      {stan.rozmowa && <Komunikat rodzaj="ok">Wysłano. <Link href={`/trener/czat?r=${stan.rozmowa}`}>Otwórz czat</Link></Komunikat>}
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
    </section>
  );
}
