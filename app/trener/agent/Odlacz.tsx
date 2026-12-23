"use client";

import { useTransition } from "react";
import { rozlaczAgenta } from "./actions";

export function Odlacz() {
  const [trwa, start] = useTransition();
  return (
    <button type="button" className="min-h-7 cursor-pointer self-start text-[13px] font-bold text-ostrzezenie" disabled={trwa} onClick={() => confirm("Odłączyć asystenta i usunąć klucz z aplikacji?") && start(async () => void (await rozlaczAgenta()))}>
      {trwa ? "Odłączam…" : "Odłącz i usuń klucz"}
    </button>
  );
}
