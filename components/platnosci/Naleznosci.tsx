"use client";

import { useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { zaplac } from "@/app/zawodnik/pakiet/actions";

export interface NaleznoscZawodnika {
  id: string;
  title: string;
  amount: number; // ile zostało do zapłaty
  calosc: number;
  due_date: string;
  zalegla: boolean;
}

const zl = (x: number) => `${x.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;

/** Nieopłacone należności z wyborem i płatnością online (Stripe Checkout). */
export function Naleznosci({ lista, online, automat }: { lista: NaleznoscZawodnika[]; online: boolean; automat: boolean }) {
  const [wybrane, setWybrane] = useState<string[]>(lista.map((x) => x.id));
  const [zapamietaj, setZapamietaj] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);
  const [trwa, start] = useTransition();
  const suma = lista.filter((x) => wybrane.includes(x.id)).reduce((a, x) => a + x.amount, 0);

  if (!lista.length) return <p className="m-0 text-sm text-ok">Wszystko opłacone. Dziękujemy!</p>;
  return (
    <div className="flex flex-col gap-2">
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {lista.map((n) => (
          <li key={n.id}>
            <label className={`flex items-center gap-2 rounded-md border px-2.5 py-2 ${n.zalegla ? "border-ostrzezenie bg-ostrzezenie-tlo" : "border-ramka bg-tlo"}`}>
              <input
                type="checkbox"
                className="size-4"
                checked={wybrane.includes(n.id)}
                onChange={(e) => setWybrane(e.target.checked ? [...wybrane, n.id] : wybrane.filter((x) => x !== n.id))}
              />
              <span className="flex-1">
                <span className="block text-sm font-bold">{n.title}</span>
                <span className={`text-[12px] ${n.zalegla ? "font-bold text-ostrzezenie" : "text-szary"}`}>
                  termin {n.due_date.split("-").reverse().join(".")}
                  {n.zalegla ? " · po terminie" : ""}
                  {n.calosc > n.amount ? ` · wpłacono ${zl(n.calosc - n.amount)} z ${zl(n.calosc)}` : ""}
                </span>
              </span>
              <b className="font-mono">{zl(n.amount)}</b>
            </label>
          </li>
        ))}
      </ul>
      {online ? (
        <>
          {!automat && (
            <label className="flex items-start gap-2 text-[13px]">
              <input type="checkbox" className="mt-0.5 size-4" checked={zapamietaj} onChange={(e) => setZapamietaj(e.target.checked)} />
              Zapamiętaj kartę i pobieraj kolejne opłaty automatycznie (możesz to wyłączyć w każdej chwili)
            </label>
          )}
          <button
            type="button"
            className="przycisk-akcent"
            disabled={trwa || !wybrane.length}
            onClick={() =>
              start(async () => {
                setBlad(null);
                const w = await zaplac(wybrane, zapamietaj);
                if (w.url) window.location.href = w.url;
                else setBlad(w.blad ?? "Nie udało się rozpocząć płatności.");
              })
            }
          >
            {trwa ? "Przekierowuję…" : `Zapłać online ${zl(suma)}`}
          </button>
          <span className="text-[11px] text-szary">Karta, Apple Pay, Google Pay, BLIK – bezpieczna płatność Stripe.</span>
        </>
      ) : (
        <p className="m-0 text-[13px] text-szary">Płatność online nie jest jeszcze włączona – zapłać przelewem lub gotówką i daj znać trenerowi.</p>
      )}
      {blad && <Komunikat rodzaj="blad">{blad}</Komunikat>}
    </div>
  );
}
