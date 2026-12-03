"use client";

import { useTransition } from "react";
import { usunGrupe } from "./actions";

export function UsunGrupe({ id, nazwa }: { id: string; nazwa: string }) {
  const [trwa, start] = useTransition();
  return (
    <button
      type="button"
      className="text-xs font-bold text-ostrzezenie"
      disabled={trwa}
      onClick={() => confirm(`Usunąć grupę „${nazwa}” razem z wiadomościami?`) && start(async () => void (await usunGrupe(id)))}
    >
      usuń grupę
    </button>
  );
}
