"use client";

import { useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { czytajKwote, rozdziel, type OtwartaOplata } from "@/lib/saldo";
import { cofnijWplate, wplataReczna } from "./actions";

export interface SaldoZawodnika {
  id: string;
  nazwa: string;
  nadplata: number;
  doZaplaty: number;
  zalegle: number;
  miesiecznie: number; // suma aktywnych pakietów, do przeliczenia nadpłaty na miesiące
  otwarte: OtwartaOplata[];
}

const zl = (x: number) => `${x.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;
const METODY = [
  ["gotowka", "gotówka"],
  ["blik", "BLIK"],
  ["przelew", "przelew"],
  ["inna", "inna"],
] as const;

function Saldo({ z }: { z: SaldoZawodnika }) {
  if (z.nadplata > 0) return <b className="font-mono whitespace-nowrap text-ok">+{zl(z.nadplata)}</b>;
  if (z.doZaplaty > 0) return <b className={`font-mono whitespace-nowrap ${z.zalegle > 0 ? "text-ostrzezenie" : ""}`}>−{zl(z.doZaplaty)}</b>;
  return <span className="font-mono whitespace-nowrap text-szary">0,00 zł</span>;
}

/** Wpłata gotówką, BLIKIEM lub przelewem na saldo wybranego zawodnika, z podglądem rozliczenia przed zapisem. */
export function WplataReczna({ zawodnicy, wybrany, dzis }: { zawodnicy: SaldoZawodnika[]; wybrany: string; dzis: string }) {
  const [id, setId] = useState(wybrany);
  const [kwota, setKwota] = useState("");
  const [metoda, setMetoda] = useState<string>("gotowka");
  const [dzien, setDzien] = useState(dzis);
  const [notatka, setNotatka] = useState("");
  const [stan, setStan] = useState<{ ok?: string; blad?: string }>({});
  const [trwa, start] = useTransition();
  const z = zawodnicy.find((x) => x.id === id);
  const ile = czytajKwote(kwota);
  const podglad = z && ile ? rozdziel(z.otwarte, ile, z.nadplata) : null;
  const mies = podglad && z && z.miesiecznie > 0 ? Math.floor((podglad.nadplata + 0.001) / z.miesiecznie) : 0;
  const podpowiedzi = z
    ? ([
        ["cała zaległość", z.zalegle],
        ["wszystko do zapłaty", z.doZaplaty > z.zalegle ? z.doZaplaty : 0],
        ["1 miesiąc", z.miesiecznie],
        ["3 miesiące", z.miesiecznie * 3],
      ] as [string, number][]).filter(([, k], i, l) => k > 0 && l.findIndex(([, x]) => x === k) === i)
    : [];
  const wybierz = (nowy: string) => {
    setId(nowy);
    setStan({});
  };

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section className="karta flex flex-col gap-2.5">
        <h2 className="naglowek">Wpłata ręczna</h2>
        <form
          className="flex flex-col gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const w = await wplataReczna({ zawodnik: id, kwota, metoda, dzien, notatka });
              setStan(w);
              if (w.ok) {
                setKwota("");
                setNotatka("");
              }
            });
          }}
        >
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Zawodnik</span>
            <select className="pole font-bold" value={id} onChange={(e) => wybierz(e.target.value)} required>
              <option value="">Wybierz zawodnika…</option>
              {zawodnicy.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nazwa}
                </option>
              ))}
            </select>
          </label>
          {z && (
            <p className="m-0 flex flex-wrap items-baseline gap-x-3 rounded-md bg-tlo px-3 py-2 text-sm">
              <span>
                Saldo: <Saldo z={z} />
              </span>
              <span className="text-[13px] text-szary">
                {z.nadplata > 0 ? "nadpłata" : z.zalegle > 0 ? `w tym po terminie ${zl(z.zalegle)}` : z.doZaplaty > 0 ? "do zapłaty, w terminie" : "wszystko opłacone"}
              </span>
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex flex-col gap-0.5">
              <span className="etykieta">Kwota (zł)</span>
              <input className="pole font-mono font-bold" inputMode="decimal" value={kwota} onChange={(e) => setKwota(e.target.value)} placeholder="np. 600" maxLength={12} required />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="etykieta">Dzień wpłaty</span>
              <input type="date" className="pole" value={dzien} max={dzis} onChange={(e) => setDzien(e.target.value)} required />
            </label>
          </div>
          {podpowiedzi.length > 0 && (
            <span className="flex flex-wrap gap-1.5">
              {podpowiedzi.map(([n, k]) => (
                <button key={n} type="button" className="przycisk-jasny min-h-7 px-2.5 text-[12px]" onClick={() => setKwota(k.toFixed(2).replace(".", ",").replace(",00", ""))}>
                  {n}: {zl(k)}
                </button>
              ))}
            </span>
          )}
          <div role="radiogroup" aria-label="Sposób zapłaty" className="flex self-start rounded-full border border-ramka bg-tlo p-0.5">
            {METODY.map(([k, n]) => (
              <button key={k} type="button" role="radio" aria-checked={metoda === k} onClick={() => setMetoda(k)} className={`min-h-8 rounded-full px-3 text-[13px] font-semibold ${metoda === k ? "bg-wybrany text-white" : "text-szary"}`}>
                {n}
              </button>
            ))}
          </div>
          <input className="pole" value={notatka} onChange={(e) => setNotatka(e.target.value)} placeholder="Notatka (widzisz ją tylko Ty)" maxLength={300} aria-label="Notatka" />

          {kwota.trim() !== "" && ile === null && <span className="text-[13px] text-ostrzezenie">Wpisz kwotę, np. 600 albo 600,50.</span>}
          {podglad && (
            <div className="flex flex-col gap-0.5 rounded-md border border-ramka px-3 py-2 text-[13px]" aria-live="polite">
              <b>Ta wpłata rozliczy:</b>
              {podglad.pozycje.length === 0 && <span className="text-szary">Brak otwartych opłat, całość zostanie nadpłatą.</span>}
              {podglad.pozycje.map((p) => (
                <span key={p.id} className="flex flex-wrap justify-between gap-x-3">
                  <span>{p.title}</span>
                  <span className="font-mono">
                    {zl(p.pokryte)}
                    {p.zostanie > 0 && <span className="text-ostrzezenie"> · zostanie {zl(p.zostanie)}</span>}
                  </span>
                </span>
              ))}
              {podglad.nadplata > 0 && (
                <span className="flex flex-wrap justify-between gap-x-3 font-bold text-ok">
                  <span>Nadpłata na kolejne opłaty{mies >= 1 ? ` (pakiet na ${mies} mies.)` : ""}</span>
                  <span className="font-mono">{zl(podglad.nadplata)}</span>
                </span>
              )}
            </div>
          )}
          <button type="submit" className="przycisk self-start" disabled={trwa || !z || !ile}>
            {trwa ? "Zapisuję…" : ile ? `Zapisz wpłatę ${zl(ile)}` : "Zapisz wpłatę"}
          </button>
        </form>
        {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
        {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
      </section>

      <section className="karta flex flex-col gap-1.5">
        <h2 className="naglowek">Salda zawodników</h2>
        <p className="m-0 text-[13px] text-szary">Plus to nadpłata, minus to kwota do zapłaty.</p>
        <ul className="m-0 flex max-h-96 list-none flex-col overflow-y-auto p-0">
          {zawodnicy.map((x) => (
            <li key={x.id}>
              <button type="button" aria-pressed={x.id === id} onClick={() => wybierz(x.id)} className={`flex min-h-8 w-full items-center justify-between gap-3 rounded-md px-2 text-left text-sm ${x.id === id ? "bg-wybrany text-white" : ""}`}>
                <span className="truncate font-semibold">{x.nazwa}</span>
                <Saldo z={x} />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function CofnijWplate({ id, opis }: { id: string; opis: string }) {
  const [trwa, start] = useTransition();
  const [blad, setBlad] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="min-h-7 text-[12px] font-bold text-ostrzezenie"
        disabled={trwa}
        aria-label={`Cofnij wpłatę: ${opis}`}
        onClick={() => confirm(`Cofnąć wpłatę ${opis}? Opłaty rozliczone tą wpłatą wrócą do nieopłaconych.`) && start(async () => setBlad((await cofnijWplate(id)).blad ?? null))}
      >
        {trwa ? "cofam…" : "cofnij"}
      </button>
      {blad && <span className="block text-[12px] text-ostrzezenie">{blad}</span>}
    </>
  );
}

