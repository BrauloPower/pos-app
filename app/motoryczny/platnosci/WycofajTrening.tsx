"use client";

import { useState, useTransition } from "react";
import { wycofajTrening1na1 } from "../actions";

export function WycofajTrening({ id, opis }: { id: string; opis: string }) {
  const [blad, setBlad] = useState<string | null>(null);
  const [trwa, start] = useTransition();
  return (
    <>
      <button
        type="button"
        className="min-h-7 text-[13px] font-bold text-ostrzezenie disabled:opacity-50"
        disabled={trwa}
        aria-label={`Wycofaj trening: ${opis}`}
        onClick={() => {
          if (!confirm(`Wycofać trening 1/1 (${opis})? Płatność zostanie anulowana.`)) return;
          start(async () => setBlad((await wycofajTrening1na1(id)).blad ?? null));
        }}
      >
        {trwa ? "wycofuję…" : "wycofaj"}
      </button>
      {blad && (
        <span role="alert" className="basis-full text-[12px] text-ostrzezenie">
          {blad}
        </span>
      )}
    </>
  );
}
