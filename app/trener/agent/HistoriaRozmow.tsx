"use client";

import { useState, useTransition } from "react";
import { TekstAI } from "@/components/ai/TekstAI";
import type { WiadomoscAI } from "@/lib/ai/typy";
import { usunRozmowe } from "./actions";

export interface RozmowaNaLiscie {
  id: string;
  kogo: string;
  tryb: string;
  ostatnia: string;
  wiadomosci: WiadomoscAI[];
}

export function HistoriaRozmow({ rozmowy }: { rozmowy: RozmowaNaLiscie[] }) {
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  return (
    <section className="karta flex flex-col gap-2">
      <h2 className="naglowek">Rozmowy z asystentem</h2>
      <p className="m-0 text-[13px] text-szary">Asystent może przeszukiwać wszystkie rozmowy. Usunięta rozmowa znika też dla niego, ale zapisane z niej wpisy w pamięci zostają.</p>
      {blad && <p role="alert" className="m-0 text-[13px] font-semibold text-ostrzezenie">{blad}</p>}
      {rozmowy.length === 0 && <p className="m-0 text-[13px] text-szary">Nie ma jeszcze rozmów.</p>}
      {rozmowy.map((r) => (
        <details key={r.id} className="rounded-lg border border-ramka bg-tlo p-2.5 text-[13px]">
          <summary className="cursor-pointer">
            <b>{r.kogo}</b>
            <span className="text-szary">
              {" "}· {new Date(r.ostatnia).toLocaleDateString("pl-PL", { day: "numeric", month: "short", timeZone: "Europe/Warsaw" })}
              {r.tryb === "trening" ? " · trening z opisu" : ""} · {r.wiadomosci.find((w) => w.role === "user")?.content.slice(0, 90)}
            </span>
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            {r.wiadomosci.map((w) =>
              w.role === "user" ? (
                <p key={w.id} className="m-0 ml-8 self-end rounded-2xl rounded-br-md bg-blekit px-3 py-2 whitespace-pre-line">{w.content}</p>
              ) : (
                <TekstAI key={w.id} tekst={w.content} />
              )
            )}
            <button
              type="button"
              className="min-h-7 cursor-pointer self-start text-[12px] font-bold text-ostrzezenie"
              disabled={trwa}
              onClick={() => confirm("Usunąć tę rozmowę na stałe?") && start(async () => setBlad((await usunRozmowe(r.id)).blad ?? ""))}
            >
              usuń rozmowę
            </button>
          </div>
        </details>
      ))}
    </section>
  );
}
