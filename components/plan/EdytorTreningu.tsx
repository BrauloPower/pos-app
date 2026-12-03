"use client";

import { useState, useTransition } from "react";
import { EdytorSchodkow } from "./EdytorSchodkow";
import { Komunikat } from "@/components/Komunikat";
import { parsujKroki, podsumuj, rozwin, SPORTY, tekstIntervals, type Element } from "@/lib/plan/kroki";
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
  const [tekst, setTekst] = useState(false);
  const [stan, setStan] = useState<Wynik>({});
  const [trwa, start] = useTransition();
  const sum = podsumuj(kroki);
  const IF = sum.sekundy ? Math.sqrt(sum.tss / ((sum.sekundy / 3600) * 100)) : 0;
  const glowne = (kategorie ?? []).filter((k) => !k.parent_id);
  const podtypy = (kategorie ?? []).filter((k) => k.parent_id && k.parent_id === t.category_id);
  const rower = t.sport === "Ride" || t.sport === "VirtualRide";
  const bezMocy = rower && rozwin(kroki).some((k) => k.cel && k.cel.rodzaj !== "power");
  const zakresy = rower && rozwin(kroki).some((k) => k.cel && !k.rampa && k.cel.od !== k.cel.do);

  const wykonaj = (f: (x: TreningWEdytorze & { steps: Element[] }) => Promise<Wynik>, zamykaj: boolean) =>
    start(async () => {
      const w = await f({ ...t, steps: kroki });
      setStan(w);
      if (w.ok && zamykaj) zamknij();
    });

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-base font-extrabold">{tytul}</h2>
        <button type="button" onClick={zamknij} className="przycisk-jasny px-2.5" aria-label="Zamknij">
          ×
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_1.2fr_1.2fr]">
        <label className="col-span-2 flex flex-col gap-0.5 sm:col-span-1">
          <span className="etykieta">Nazwa</span>
          <input className="pole" value={t.name} maxLength={120} onChange={(e) => setT({ ...t, name: e.target.value })} autoFocus={!t.id} />
        </label>
        <label className="flex flex-col gap-0.5">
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
          <label className="flex flex-col gap-0.5">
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
          <label className="flex flex-col gap-0.5">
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
        {!dni && podtypy.length > 0 && (
          <label className="flex flex-col gap-0.5">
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
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-0.5 rounded-md bg-tlo px-2.5 py-1.5 font-mono text-[12px]">
        <span>
          czas <b>{sum.sekundy ? czas(sum.sekundy) : "—"}</b>
        </span>
        {sum.metry > 0 && (
          <span>
            dystans <b>{liczbaPL(sum.metry)} m</b>
          </span>
        )}
        <span>
          TSS <b>{sum.tss || "—"}</b>
        </span>
        <span>
          IF <b>{IF ? liczbaPL(IF, 2) : "—"}</b>
        </span>
        <button type="button" className="ml-auto font-sans text-[11px] font-bold text-glowny" onClick={() => setTekst(!tekst)}>
          {tekst ? "ukryj tekst intervals.icu" : "tekst intervals.icu"}
        </button>
      </div>
      {tekst && <pre className="m-0 overflow-auto rounded-md bg-atrament p-2.5 font-mono text-[11px] text-white">{tekstIntervals(kroki) || "—"}</pre>}

      <EdytorSchodkow kroki={kroki} zmien={setKroki} sport={t.sport} progi={progi} />

      {rower && (bezMocy || zakresy) && (
        <p className="m-0 rounded-md bg-ostrzezenie-tlo px-2.5 py-1.5 text-[12px] text-ostrzezenie">
          {bezMocy
            ? "Tryb ERG na trenażerze działa tylko z celem mocy (% FTP) – kroki z tętnem/tempem trenażer pominie."
            : "W ERG trenażer trzyma środek zakresu. Dla dokładnej mocy ustaw „wartość (ERG)”."}
        </p>
      )}

      <label className="flex flex-col gap-0.5">
        <span className="etykieta">Opis dla zawodnika</span>
        <textarea
          className="pole min-h-14"
          value={t.description ?? ""}
          maxLength={4000}
          onChange={(e) => setT({ ...t, description: e.target.value })}
          placeholder="Cel treningu, wskazówki, kadencja…"
        />
      </label>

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
