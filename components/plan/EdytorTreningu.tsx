"use client";

import { useState, useTransition } from "react";
import { EdytorKrokow } from "./EdytorKrokow";
import { Komunikat } from "@/components/Komunikat";
import { opisKroku, parsujKroki, podsumuj, rozwin, SPORTY, tekstIntervals, type Element } from "@/lib/plan/kroki";
import { czas, liczbaPL } from "@/lib/format-sport";

export interface TreningWEdytorze {
  id?: string | null;
  name: string;
  sport: string;
  description: string | null;
  steps: unknown;
  day?: string;
  category_id?: string | null;
  subtype_id?: string | null;
  library_id?: string | null;
}

export type Kategoria = { id: string; name: string; parent_id: string | null };
type Wynik = { ok?: string; blad?: string; id?: string };

export function EdytorTreningu({
  poczatek,
  tytul,
  dni,
  kategorie,
  progi,
  zapisz,
  zapiszWBibliotece,
  zamknij,
}: {
  poczatek: TreningWEdytorze;
  tytul: string;
  dni?: { dzien: string; etykieta: string }[];
  kategorie?: Kategoria[];
  progi?: { ftp?: number | null; lthr?: number | null };
  zapisz: (t: TreningWEdytorze & { steps: Element[] }) => Promise<Wynik>;
  zapiszWBibliotece?: (t: TreningWEdytorze & { steps: Element[] }) => Promise<Wynik>;
  zamknij: () => void;
}) {
  const [t, setT] = useState<TreningWEdytorze>(poczatek);
  const [kroki, setKroki] = useState<Element[]>(() => parsujKroki(poczatek.steps));
  const [podglad, setPodglad] = useState(false);
  const [stan, setStan] = useState<Wynik>({});
  const [trwa, start] = useTransition();
  const sum = podsumuj(kroki);
  const glowne = (kategorie ?? []).filter((k) => !k.parent_id);
  const podtypy = (kategorie ?? []).filter((k) => k.parent_id && k.parent_id === t.category_id);

  const wykonaj = (f: (x: TreningWEdytorze & { steps: Element[] }) => Promise<Wynik>, zamykaj: boolean) =>
    start(async () => {
      const w = await f({ ...t, steps: kroki });
      setStan(w);
      if (w.ok && zamykaj) zamknij();
    });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="naglowek">{tytul}</h2>
        <button type="button" onClick={zamknij} className="przycisk-jasny min-h-9 px-3" aria-label="Zamknij">
          ×
        </button>
      </div>
      <label className="flex flex-col gap-1">
        <span className="etykieta">Nazwa</span>
        <input className="pole" value={t.name} maxLength={120} onChange={(e) => setT({ ...t, name: e.target.value })} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="etykieta">Sport</span>
          <select className="pole" value={t.sport} onChange={(e) => setT({ ...t, sport: e.target.value })}>
            {SPORTY.map((s) => (
              <option key={s.kod} value={s.kod}>
                {s.nazwa}
              </option>
            ))}
          </select>
        </label>
        {dni ? (
          <label className="flex flex-col gap-1">
            <span className="etykieta">Dzień</span>
            <select className="pole" value={t.day} onChange={(e) => setT({ ...t, day: e.target.value })}>
              {dni.map((d) => (
                <option key={d.dzien} value={d.dzien}>
                  {d.etykieta}
                </option>
              ))}
            </select>
          </label>
        ) : kategorie ? (
          <label className="flex flex-col gap-1">
            <span className="etykieta">Kategoria</span>
            <select className="pole" value={t.category_id ?? ""} onChange={(e) => setT({ ...t, category_id: e.target.value || null, subtype_id: null })}>
              <option value="">—</option>
              {glowne.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      {!dni && podtypy.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className="etykieta">Podtyp</span>
          <select className="pole" value={t.subtype_id ?? ""} onChange={(e) => setT({ ...t, subtype_id: e.target.value || null })}>
            <option value="">—</option>
            {podtypy.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex flex-col gap-1">
        <span className="etykieta">Opis dla zawodnika</span>
        <textarea
          className="pole min-h-20"
          value={t.description ?? ""}
          maxLength={4000}
          onChange={(e) => setT({ ...t, description: e.target.value })}
          placeholder="Cel treningu, wskazówki, kadencja…"
        />
      </label>

      <div className="flex flex-col gap-1">
        <span className="etykieta">Struktura</span>
        <EdytorKrokow kroki={kroki} zmien={setKroki} />
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-2xl bg-tlo px-3.5 py-2.5 text-sm">
        <span>
          Czas <b>{sum.sekundy ? czas(sum.sekundy) : "—"}</b>
        </span>
        {sum.metry > 0 && (
          <span>
            Dystans <b>{liczbaPL(sum.metry)} m</b>
          </span>
        )}
        <span>
          TSS ~<b>{sum.tss || "—"}</b>
        </span>
        <button type="button" className="ml-auto text-xs font-bold text-glowny" onClick={() => setPodglad(!podglad)}>
          {podglad ? "ukryj podgląd" : "podgląd"}
        </button>
      </div>
      {podglad && (
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-2xl border border-ramka p-3 text-sm">
            <p className="etykieta m-0 mb-1">Tak zobaczy zawodnik</p>
            <ol className="m-0 flex list-none flex-col gap-0.5 p-0">
              {rozwin(kroki).map((k, i) => (
                <li key={i}>{opisKroku(k, progi)}</li>
              ))}
            </ol>
          </div>
          <pre className="m-0 overflow-auto rounded-2xl bg-atrament p-3 font-mono text-xs text-white">{tekstIntervals(kroki) || "—"}</pre>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="przycisk" disabled={trwa} onClick={() => wykonaj(zapisz, true)}>
          {trwa ? "Zapisuję…" : "Zapisz"}
        </button>
        {zapiszWBibliotece && (
          <button type="button" className="przycisk-jasny" disabled={trwa} onClick={() => wykonaj(zapiszWBibliotece, false)}>
            Zapisz w bibliotece
          </button>
        )}
        {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
        {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
      </div>
    </div>
  );
}
