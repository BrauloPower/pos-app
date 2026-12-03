"use client";

import { useTransition } from "react";
import { oznaczKomunikat } from "./actions";

export function PrzyciskPrzeczytane({ id }: { id: string }) {
  const [trwa, start] = useTransition();
  return (
    <button type="button" className="przycisk-akcent mt-2 min-h-8" disabled={trwa} onClick={() => start(() => oznaczKomunikat(id))}>
      {trwa ? "…" : "Przeczytane"}
    </button>
  );
}
