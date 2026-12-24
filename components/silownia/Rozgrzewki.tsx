"use client";

import { useState, useTransition } from "react";
import { usunRozgrzewke, zapiszRozgrzewke } from "@/app/silownia/actions";
import { Komunikat } from "@/components/Komunikat";
import { pelnaNazwa } from "@/lib/silownia/cwiczenia";
import { nowyKlucz, porzadkujTempo, type Rozgrzewka } from "@/lib/silownia/programy";
import { Okno } from "./Okno";
import { WyborCwiczenia, type CwiczenieNaLiscie } from "./WyborCwiczenia";

type Wynik = { ok?: string; blad?: string };
type Wiersz = { klucz: string; exercise_id: string; quantity: string; tempo: string; note: string };

export function Rozgrzewki({ rozgrzewki, cwiczenia: poczatek }: { rozgrzewki: Rozgrzewka[]; cwiczenia: CwiczenieNaLiscie[] }) {
  const [cwiczenia, setCwiczenia] = useState(poczatek);
  const [edycja, setEdycja] = useState<Rozgrzewka | "nowa" | null>(null);
  const [stan, setStan] = useState<Wynik>({});
  const nazwa = (id: string) => pelnaNazwa(cwiczenia.find((c) => c.id === id) ?? { name: "Ćwiczenie" });
  return (
    <section className="karta flex flex-col gap-3" aria-label="Rozgrzewki">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="naglowek">Rozgrzewki</h2>
        <button type="button" className="przycisk" onClick={() => setEdycja("nowa")}>
          + Nowa rozgrzewka
        </button>
      </div>
      <p className="m-0 text-sm text-szary">Gotowy zestaw wybierasz przy sesji programu. Jedna rozgrzewka może służyć wielu programom.</p>
      {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
      {rozgrzewki.length === 0 && <p className="m-0 text-sm text-szary">Nie ma jeszcze żadnej rozgrzewki.</p>}
      <ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-2 xl:grid-cols-3">
        {rozgrzewki.map((r) => (
          <li key={r.id}>
            <button type="button" className="flex h-full w-full flex-col gap-1 rounded-md border border-ramka px-3 py-2.5 text-left disabled:cursor-default" onClick={() => setEdycja(r)} disabled={!r.moja}>
              <span className="font-bold">{r.name}</span>
              <span className="text-[13px] text-szary">{r.pozycje.map((p) => nazwa(p.exercise_id)).join(", ")}</span>
              <span className="text-[12px] text-szary">
                {r.uzycia ? `używana w sesjach: ${r.uzycia}` : "jeszcze nieużywana"}
                {!r.moja && " · tylko do odczytu"}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {edycja && (
        <EdytorRozgrzewki
          rozgrzewka={edycja === "nowa" ? null : edycja}
          cwiczenia={cwiczenia}
          dodano={(c) => setCwiczenia((l) => [...l, c])}
          zamknij={() => setEdycja(null)}
          gotowe={(w) => {
            setStan(w);
            setEdycja(null);
          }}
        />
      )}
    </section>
  );
}

function EdytorRozgrzewki({ rozgrzewka: r, cwiczenia, dodano, zamknij, gotowe }: { rozgrzewka: Rozgrzewka | null; cwiczenia: CwiczenieNaLiscie[]; dodano: (c: CwiczenieNaLiscie) => void; zamknij: () => void; gotowe: (w: Wynik) => void }) {
  const [name, setName] = useState(r?.name ?? "");
  const [lista, setLista] = useState<Wiersz[]>(() => (r?.pozycje ?? []).map((p, i) => ({ klucz: `p${i}`, exercise_id: p.exercise_id, quantity: p.quantity ?? "", tempo: p.tempo ?? "", note: p.note ?? "" })));
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  const ustaw = (i: number, z: Partial<Wiersz>) => setLista((l) => l.map((w, j) => (j === i ? { ...w, ...z } : w)));
  const wykonaj = (f: () => Promise<Wynik>) =>
    start(async () => {
      setBlad("");
      try {
        const w = await f();
        if (w.blad) setBlad(w.blad);
        else gotowe(w);
      } catch {
        setBlad("Brak połączenia. Spróbuj ponownie.");
      }
    });
  return (
    <Okno tytul={r ? "Edytuj rozgrzewkę" : "Nowa rozgrzewka"} zamknij={zamknij} szerokosc="max-w-3xl">
      {r && r.uzycia > 0 && <Komunikat rodzaj="info">Zmiana zadziała we wszystkich sesjach, które używają tej rozgrzewki ({r.uzycia}), także w przyszłych treningach zawodników.</Komunikat>}
      <input className="pole font-bold" value={name} maxLength={120} autoFocus={!r} onChange={(e) => setName(e.target.value)} placeholder="Nazwa, np. Rozgrzewka – dół" aria-label="Nazwa rozgrzewki" />
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {lista.map((w, i) => (
          <li key={w.klucz} className="grid grid-cols-[1fr_auto] items-center gap-1.5 border-t border-linia pt-1.5 md:grid-cols-[minmax(0,1.6fr)_6rem_4.5rem_minmax(0,1fr)_auto] md:border-0 md:pt-0">
            <b className="min-w-0 text-sm">{pelnaNazwa(cwiczenia.find((c) => c.id === w.exercise_id) ?? { name: "Ćwiczenie" })}</b>
            <span className="flex md:order-last">
              {(
                [
                  ["↑", -1, i === 0],
                  ["↓", 1, i === lista.length - 1],
                ] as const
              ).map(([znak, o, nie]) => (
                <button key={znak} type="button" disabled={nie} className="min-h-8 min-w-7 text-szary disabled:opacity-30" aria-label={o < 0 ? "Wyżej" : "Niżej"} onClick={() => setLista((l) => { const n = [...l]; [n[i], n[i + o]] = [n[i + o], n[i]]; return n; })}>
                  {znak}
                </button>
              ))}
              <button type="button" className="min-h-8 min-w-7 font-bold text-ostrzezenie" aria-label="Usuń ćwiczenie" onClick={() => setLista((l) => l.filter((_, j) => j !== i))}>
                ×
              </button>
            </span>
            <span className="col-span-2 grid grid-cols-[1fr_4.5rem_1.4fr] gap-1.5 md:contents">
              <input className="pole px-2 py-1" value={w.quantity} maxLength={30} placeholder="2x10" aria-label="Ile" onChange={(e) => ustaw(i, { quantity: e.target.value })} />
              <input className="pole px-2 py-1" value={w.tempo} maxLength={4} placeholder="tempo" aria-label="Tempo" onChange={(e) => ustaw(i, { tempo: porzadkujTempo(e.target.value) })} />
              <input className="pole px-2 py-1" value={w.note} maxLength={500} placeholder="uwaga" aria-label="Uwaga" onChange={(e) => ustaw(i, { note: e.target.value })} />
            </span>
          </li>
        ))}
      </ul>
      <WyborCwiczenia cwiczenia={cwiczenia} dodano={dodano} wybierz={(id) => setLista((l) => [...l, { klucz: nowyKlucz(), exercise_id: id, quantity: "", tempo: "", note: "" }])} />
      {blad && <Komunikat rodzaj="blad">{blad}</Komunikat>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="przycisk" disabled={trwa} onClick={() => wykonaj(() => zapiszRozgrzewke({ id: r?.id ?? null, name, pozycje: lista }))}>
          {trwa ? "Zapisuję…" : "Zapisz"}
        </button>
        {r && (
          <button type="button" className="ml-auto text-sm font-bold text-ostrzezenie" disabled={trwa || r.uzycia > 0} title={r.uzycia ? "Najpierw wybierz inną rozgrzewkę w sesjach, które jej używają" : undefined} onClick={() => confirm(`Usunąć „${r.name}”?`) && wykonaj(() => usunRozgrzewke(r.id))}>
            {r.uzycia ? "Używana – nie można usunąć" : "Usuń"}
          </button>
        )}
      </div>
    </Okno>
  );
}
