"use client";

import { useState, useTransition } from "react";
import { anulujNaleznosc, cofnijWplate, faktura, rozlaczStripe, usunPakietZawodnika } from "./actions";

export function AkcjeNaleznosci({ id, status, faktura: maFakture, metoda }: { id: string; status: string; faktura: boolean; metoda: string | null }) {
  const [trwa, start] = useTransition();
  const [info, setInfo] = useState<{ ok?: string; blad?: string }>({});
  const wykonaj = (f: () => Promise<{ ok?: string; blad?: string }>) => start(async () => setInfo(await f()));
  return (
    <div className="flex flex-col items-end gap-1 text-[12px] font-bold">
      <span className="flex flex-wrap justify-end gap-2.5">
        {status === "oczekuje" && (
          <button type="button" className="text-ostrzezenie" disabled={trwa} onClick={() => confirm("Anulować należność?") && wykonaj(() => anulujNaleznosc(id))}>
            anuluj
          </button>
        )}
        {status === "oplacona" && metoda !== "stripe" && (
          <button type="button" className="text-szary" disabled={trwa} onClick={() => confirm("Cofnąć zapis wpłaty?") && wykonaj(() => cofnijWplate(id))}>
            cofnij wpłatę
          </button>
        )}
        {status !== "anulowana" && !maFakture && (
          <button type="button" className="text-glowny" disabled={trwa} onClick={() => confirm("Wystawić fakturę w Fakturowo?") && wykonaj(() => faktura(id))}>
            {trwa ? "…" : "FV"}
          </button>
        )}
      </span>
      {info.ok && <span className="max-w-60 text-right font-normal text-ok">{info.ok}</span>}
      {info.blad && <span className="max-w-60 text-right font-normal text-ostrzezenie">{info.blad}</span>}
    </div>
  );
}

export function RozlaczStripe() {
  const [trwa, start] = useTransition();
  return (
    <button
      type="button"
      className="self-start text-[12px] font-bold text-szary"
      disabled={trwa}
      onClick={() => confirm("Odłączyć Stripe? Zawodnicy nie będą mogli płacić online.") && start(async () => void (await rozlaczStripe()))}
    >
      odłącz Stripe
    </button>
  );
}

export function UsunPakiet({ id }: { id: string }) {
  const [trwa, start] = useTransition();
  return (
    <button
      type="button"
      className="mt-1 text-[12px] font-bold text-ostrzezenie"
      disabled={trwa}
      onClick={() => confirm("Usunąć ten pakiet? Naliczone już opłaty zostaną (możesz je anulować w Należnościach).") && start(async () => void (await usunPakietZawodnika(id)))}
    >
      usuń pakiet
    </button>
  );
}
