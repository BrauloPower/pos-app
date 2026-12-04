"use client";

import { useTransition } from "react";
import { anulujProsbe, wylaczAutomat } from "./actions";

export function WylaczAutomat() {
  const [trwa, start] = useTransition();
  return (
    <button type="button" className="text-[12px] font-bold text-szary" disabled={trwa} onClick={() => confirm("Wyłączyć płatności automatyczne?") && start(async () => void (await wylaczAutomat()))}>
      wyłącz
    </button>
  );
}

export function AnulujProsbe({ id }: { id: string }) {
  const [trwa, start] = useTransition();
  return (
    <button type="button" className="text-[12px] font-bold text-szary" disabled={trwa} onClick={() => start(async () => void (await anulujProsbe(id)))}>
      anuluj
    </button>
  );
}
