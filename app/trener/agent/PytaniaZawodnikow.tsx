"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { TekstAI } from "@/components/ai/TekstAI";
import { usunRozmowe } from "./actions";

export interface PytanieNaLiscie {
  id: number;
  sesja: string;
  zawodnikId: string;
  kto: string;
  kiedy: string;
  pytanie: string;
  odpowiedz: string;
}

export function PytaniaZawodnikow({ pytania }: { pytania: PytanieNaLiscie[] }) {
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  return (
    <>
      {blad && <p role="alert" className="m-0 text-[13px] font-semibold text-ostrzezenie">{blad}</p>}
      {pytania.length === 0 && <p className="m-0 text-[13px] text-szary">Nikt jeszcze o nic nie zapytał.</p>}
      {pytania.map((p) => (
        <details key={p.id} className="rounded-lg border border-ramka bg-tlo p-2.5 text-[13px]">
          <summary className="cursor-pointer">
            <b>{p.kto}</b>
            <span className="text-szary"> · {new Date(p.kiedy).toLocaleString("pl-PL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Warsaw" })}</span>
            <span className="mt-0.5 block whitespace-pre-line [overflow-wrap:anywhere]">{p.pytanie}</span>
          </summary>
          <div className="mt-2 flex flex-col gap-2 border-t border-ramka pt-2">
            <span className="text-[12px] font-semibold text-szary">Odpowiedź asystenta</span>
            {p.odpowiedz ? <TekstAI tekst={p.odpowiedz} raport={`/trener/raport/${p.zawodnikId}?a=`} /> : <span className="text-szary">Brak zapisanej odpowiedzi.</span>}
            <span className="flex flex-wrap gap-3 text-[12px] font-bold">
              <Link href={`/trener/kalendarz?z=${p.zawodnikId}`}>otwórz plan</Link>
              <button type="button" className="cursor-pointer text-ostrzezenie" disabled={trwa} onClick={() => confirm("Usunąć na stałe całą rozmowę, z której pochodzi to pytanie?") && start(async () => setBlad((await usunRozmowe(p.sesja, true)).blad ?? ""))}>usuń rozmowę</button>
            </span>
          </div>
        </details>
      ))}
    </>
  );
}
