"use client";

import { useTransition } from "react";
import { usunKomunikat } from "./actions";

export function UsunKomunikat({ id }: { id: string }) {
  const [trwa, start] = useTransition();
  return (
    <button type="button" className="text-xs font-bold text-szary" disabled={trwa} onClick={() => confirm("Usunąć komunikat?") && start(async () => void (await usunKomunikat(id)))}>
      usuń
    </button>
  );
}
