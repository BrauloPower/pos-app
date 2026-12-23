"use client";

import { useState, useTransition } from "react";
import { ocenWpis, udostepnijWpis, usunWpis, zapiszWpis } from "@/app/trener/agent/actions";
import { KATEGORIE_PAMIECI, type WpisPamieci } from "@/lib/ai/typy";

/** Jeden wpis pamięci: zatwierdzenie wniosku agenta, poprawka, usunięcie. */
export function WpisPamieciKarta({ wpis, podpis, poZmianie }: { wpis: WpisPamieci; podpis?: string; poZmianie?: () => void }) {
  const [w, setW] = useState(wpis);
  const [edycja, setEdycja] = useState(false);
  const [tresc, setTresc] = useState(wpis.content);
  const [kategoria, setKategoria] = useState(wpis.category);
  const [blad, setBlad] = useState("");
  const [usuniety, setUsuniety] = useState(false);
  const [trwa, start] = useTransition();
  const wykonaj = (f: () => Promise<{ blad?: string }>, potem: () => void) =>
    start(async () => {
      const r = await f();
      setBlad(r.blad ?? "");
      if (!r.blad) {
        potem();
        poZmianie?.();
      }
    });
  if (usuniety) return null;
  const maly = "min-h-7 cursor-pointer text-[12px] font-bold disabled:opacity-50";

  return (
    <div className={`flex flex-col gap-1.5 rounded-lg border p-2.5 text-[13px] ${w.status === "propozycja" ? "border-ostrzezenie-jasny bg-ostrzezenie-tlo" : "border-ramka bg-tlo"} ${w.status === "odrzucona" ? "opacity-60" : ""}`}>
      <span className="text-[12px] text-szary">
        {[podpis, w.category, w.status === "propozycja" ? "wniosek asystenta – do zatwierdzenia" : w.status === "odrzucona" ? "usunięte z pamięci" : w.origin === "agent" ? "wniosek asystenta, zatwierdzony" : "od trenera", w.status === "aktywna" && w.dla_zawodnika ? "asystent może o tym mówić" : ""].filter(Boolean).join(" · ")}
      </span>
      {edycja ? (
        <>
          <select className="pole py-1.5" value={kategoria} onChange={(e) => setKategoria(e.target.value)} aria-label="Kategoria">
            {KATEGORIE_PAMIECI.map((k) => <option key={k}>{k}</option>)}
          </select>
          <textarea className="pole min-h-20" value={tresc} maxLength={1500} onChange={(e) => setTresc(e.target.value)} aria-label="Treść" />
        </>
      ) : (
        <span className="[overflow-wrap:anywhere]">{w.content}</span>
      )}
      {w.basis && !edycja && <span className="text-[12px] text-szary">Podstawa: {w.basis}</span>}
      <div className="flex flex-wrap gap-x-4">
        {edycja ? (
          <>
            <button type="button" className={`${maly} text-glowny`} disabled={trwa || !tresc.trim()} onClick={() => wykonaj(() => zapiszWpis({ id: w.id, athlete_id: w.athlete_id, category: kategoria, content: tresc }), () => { setW({ ...w, content: tresc.trim(), category: kategoria, status: "aktywna" }); setEdycja(false); })}>
              zapisz
            </button>
            <button type="button" className={`${maly} text-szary`} onClick={() => setEdycja(false)}>anuluj</button>
          </>
        ) : (
          <>
            {w.status !== "aktywna" && <button type="button" className={`${maly} text-ok`} disabled={trwa} onClick={() => wykonaj(() => ocenWpis(w.id, true), () => setW({ ...w, status: "aktywna" }))}>{w.status === "propozycja" ? "zatwierdź" : "przywróć"}</button>}
            {w.status === "propozycja" && <button type="button" className={`${maly} text-ostrzezenie`} disabled={trwa} onClick={() => wykonaj(() => ocenWpis(w.id, false), () => setW({ ...w, status: "odrzucona" }))}>odrzuć</button>}
            <button type="button" className={`${maly} text-glowny`} onClick={() => { setTresc(w.content); setKategoria(w.category); setEdycja(true); }}>popraw</button>
            {w.status === "aktywna" && <button type="button" className={`${maly} text-szary`} disabled={trwa} onClick={() => wykonaj(() => udostepnijWpis(w.id, !w.dla_zawodnika), () => setW({ ...w, dla_zawodnika: !w.dla_zawodnika }))}>{w.dla_zawodnika ? "ukryj przed zawodnikami" : w.athlete_id ? "udostępnij asystentowi zawodnika" : "udostępnij asystentowi zawodników"}</button>}
            {w.status !== "propozycja" && <button type="button" className={`${maly} text-szary`} disabled={trwa} onClick={() => wykonaj(() => usunWpis(w.id), () => setUsuniety(true))}>usuń</button>}
          </>
        )}
      </div>
      {blad && <span role="alert" className="text-[12px] font-semibold text-ostrzezenie">{blad}</span>}
    </div>
  );
}
