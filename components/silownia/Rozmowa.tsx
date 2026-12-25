"use client";

import { useState, useTransition } from "react";
import { odpiszPodTreningiem } from "@/app/silownia/ocena-actions";
import { MAKS_UWAGA, podzielLinki, type OdpowiedzWpisu } from "@/lib/silownia/ocena";

/** Tekst, w którym adresy stron można kliknąć. */
export function TekstZLinkami({ tekst }: { tekst: string }) {
  return podzielLinki(tekst).map((x, i) =>
    x.adres ? (
      <a key={i} href={x.adres} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold underline underline-offset-2 [overflow-wrap:anywhere]">
        {x.tekst}
      </a>
    ) : (
      x.tekst
    )
  );
}

/** Rozmowa pod treningiem z polem odpowiedzi. `poWyslaniu` np. zamyka okno albo odświeża listę. */
export function Rozmowa({ wpis, odpowiedzi, etykieta, podpowiedz, tylkoOdczyt, poWyslaniu }: { wpis: string; odpowiedzi: OdpowiedzWpisu[]; etykieta: string; podpowiedz?: string; tylkoOdczyt?: boolean; poWyslaniu?: () => void }) {
  const [tekst, setTekst] = useState("");
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  const wyslij = () =>
    start(async () => {
      try {
        const w = await odpiszPodTreningiem(wpis, tekst);
        setBlad(w.blad ?? "");
        if (w.blad) return;
        setTekst("");
        poWyslaniu?.();
      } catch {
        setBlad("Brak połączenia. Spróbuj ponownie.");
      }
    });
  return (
    <div className="flex flex-col gap-2.5">
      {!!odpowiedzi.length && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {odpowiedzi.map((o) => (
            <li key={o.id} className={`rounded-xl px-3 py-2 text-sm ${o.odZawodnika ? "bg-tlo" : "border-l-2 border-l-akcent bg-blekit"}`}>
              <span className="flex flex-wrap justify-between gap-x-3 text-[12px] text-szary">
                <b className="text-atrament">{o.autor}</b>
                {o.kiedy}
              </span>
              <span className="whitespace-pre-line [overflow-wrap:anywhere]">
                <TekstZLinkami tekst={o.tresc} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {!tylkoOdczyt && <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-[13px] font-semibold">
          {etykieta}
          <textarea value={tekst} onChange={(e) => setTekst(e.target.value)} maxLength={MAKS_UWAGA} rows={2} placeholder={podpowiedz} className="pole resize-none font-normal" />
        </label>
        <button type="button" className="przycisk shrink-0" disabled={trwa || !tekst.trim()} onClick={wyslij}>
          {trwa ? "Wysyłam…" : "Wyślij"}
        </button>
      </div>}
      {blad && (
        <p role="alert" className="m-0 text-sm font-semibold text-ostrzezenie">
          {blad}
        </p>
      )}
    </div>
  );
}
