"use client";

import { useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { dataPL } from "@/lib/daty";
import { SPORTY } from "@/lib/plan/kroki";
import { usunZawody, zapiszZawodyTrener } from "@/app/trener/kalendarz/actions";
import { usunZawodyZawodnik, zapiszZawodyZawodnik } from "@/app/zawodnik/plan/actions";

export interface WpisZawodow {
  id: string;
  name: string;
  day: string;
  sport: string | null;
  distance: string | null;
  priority: string | null;
  proposed_priority: string | null;
  goal: string | null;
  odZawodnika?: boolean;
}

const KOLOR: Record<string, string> = {
  A: "bg-ostrzezenie-tlo text-ostrzezenie",
  B: "bg-blekit text-glowny",
  C: "bg-tlo text-szary",
};

const PUSTY = { id: "", name: "", day: "", sport: "", distance: "", priority: "", proposed_priority: "", goal: "" };

/** Kalendarz zawodów: trener ustala priorytet A/B/C, zawodnik tylko go proponuje. */
export function Zawody({
  zawodnikId,
  rola,
  zawody,
  tylkoOdczyt = false,
  dzien = "",
  poZmianie,
}: {
  zawodnikId: string;
  rola: "trener" | "zawodnik";
  zawody: WpisZawodow[];
  tylkoOdczyt?: boolean;
  dzien?: string; // podpowiadana data nowych zawodów
  poZmianie?: () => void;
}) {
  const [edycja, setEdycja] = useState<typeof PUSTY | null>(null);
  const [stan, setStan] = useState<{ ok?: string; blad?: string }>({});
  const [trwa, start] = useTransition();
  const trener = rola === "trener";

  const zapisz = () =>
    edycja &&
    start(async () => {
      const w = trener
        ? await zapiszZawodyTrener({ ...edycja, id: edycja.id || null, athlete_id: zawodnikId })
        : await zapiszZawodyZawodnik({ ...edycja, id: edycja.id || null });
      setStan(w);
      if (w.ok) {
        setEdycja(null);
        poZmianie?.();
      }
    });
  const usun = (id: string) =>
    confirm("Usunąć zawody?") &&
    start(async () => {
      const w = trener ? await usunZawody(id) : await usunZawodyZawodnik(id);
      setStan(w);
      if (w.ok) poZmianie?.();
    });

  return (
    <section className="karta flex flex-col gap-3" aria-label="Kalendarz zawodów">
      <div className="flex items-center justify-between gap-2">
        <h2 className="naglowek">Zawody</h2>
        {!tylkoOdczyt && !edycja && (
          <button type="button" className="przycisk-jasny min-h-9" onClick={() => setEdycja({ ...PUSTY, day: dzien })}>
            + Dodaj zawody
          </button>
        )}
      </div>

      {zawody.length === 0 && !edycja && <p className="m-0 text-sm text-szary">Brak zaplanowanych zawodów.</p>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {zawody.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-tlo px-3.5 py-2.5">
            <span className={`znaczek ${KOLOR[r.priority ?? ""] ?? "bg-tlo text-szary"}`}>
              {r.priority ? `priorytet ${r.priority}` : r.proposed_priority ? `propozycja ${r.proposed_priority}` : "bez priorytetu"}
            </span>
            <span className="font-bold">{r.name}</span>
            <span className="text-sm text-szary">
              {dataPL(r.day, { day: "numeric", month: "long", year: "numeric" })}
              {r.distance ? ` · ${r.distance}` : ""}
              {r.goal ? ` · cel: ${r.goal}` : ""}
            </span>
            {trener && r.odZawodnika && <span className="znaczek bg-tlo text-szary">dodał zawodnik</span>}
            {!tylkoOdczyt && (
              <span className="ml-auto flex gap-3 text-xs font-bold">
                <button
                  type="button"
                  className="text-glowny"
                  onClick={() =>
                    setEdycja({
                      id: r.id,
                      name: r.name,
                      day: r.day,
                      sport: r.sport ?? "",
                      distance: r.distance ?? "",
                      priority: r.priority ?? r.proposed_priority ?? "",
                      proposed_priority: r.proposed_priority ?? "",
                      goal: r.goal ?? "",
                    })
                  }
                >
                  edytuj
                </button>
                <button type="button" className="text-ostrzezenie" onClick={() => usun(r.id)}>
                  usuń
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>

      {edycja && (
        <div className="grid gap-2 rounded-2xl border border-ramka p-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="etykieta">Nazwa</span>
            <input className="pole" value={edycja.name} onChange={(e) => setEdycja({ ...edycja, name: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="etykieta">Data</span>
            <input type="date" className="pole" value={edycja.day} onChange={(e) => setEdycja({ ...edycja, day: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="etykieta">Sport</span>
            <select className="pole" value={edycja.sport} onChange={(e) => setEdycja({ ...edycja, sport: e.target.value })}>
              <option value="">—</option>
              {SPORTY.map((s) => (
                <option key={s.kod} value={s.kod}>
                  {s.nazwa}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="etykieta">Dystans</span>
            <input className="pole" value={edycja.distance} placeholder="np. 70.3, 10 km" onChange={(e) => setEdycja({ ...edycja, distance: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="etykieta">{trener ? "Priorytet" : "Proponowany priorytet"}</span>
            <select
              className="pole"
              value={trener ? edycja.priority : edycja.proposed_priority}
              onChange={(e) => setEdycja(trener ? { ...edycja, priority: e.target.value } : { ...edycja, proposed_priority: e.target.value })}
            >
              <option value="">—</option>
              <option value="A">A – główny start</option>
              <option value="B">B – ważny</option>
              <option value="C">C – treningowy</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="etykieta">Cel</span>
            <input className="pole" value={edycja.goal} placeholder="np. poniżej 4:30" onChange={(e) => setEdycja({ ...edycja, goal: e.target.value })} />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="button" className="przycisk" disabled={trwa} onClick={zapisz}>
              {trwa ? "Zapisuję…" : "Zapisz"}
            </button>
            <button type="button" className="przycisk-jasny" onClick={() => setEdycja(null)}>
              Anuluj
            </button>
          </div>
        </div>
      )}
      {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
    </section>
  );
}
