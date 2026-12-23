"use client";

import { useState, useTransition } from "react";
import { KATEGORIE_PAMIECI } from "@/lib/ai/typy";
import { zapiszWpis } from "./actions";

export function NowyWpis({ zawodnikId, przyklad }: { zawodnikId: string | null; przyklad: string }) {
  const [tresc, setTresc] = useState("");
  const [kategoria, setKategoria] = useState<string>(zawodnikId ? "Preferencje" : "Metodyka");
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await zapiszWpis({ athlete_id: zawodnikId, category: kategoria, content: tresc });
          setBlad(r.blad ?? "");
          if (!r.blad) setTresc("");
        });
      }}
    >
      <textarea className="pole min-h-16" value={tresc} maxLength={1500} placeholder={przyklad} aria-label="Nowy wpis" onChange={(e) => setTresc(e.target.value)} />
      <div className="flex gap-2">
        <select className="pole flex-1 py-1.5" value={kategoria} aria-label="Kategoria" onChange={(e) => setKategoria(e.target.value)}>
          {KATEGORIE_PAMIECI.map((k) => <option key={k}>{k}</option>)}
        </select>
        <button type="submit" className="przycisk px-4" disabled={trwa || !tresc.trim()}>{trwa ? "Zapisuję…" : "Dodaj"}</button>
      </div>
      {blad && <span role="alert" className="text-[13px] font-semibold text-ostrzezenie">{blad}</span>}
    </form>
  );
}
