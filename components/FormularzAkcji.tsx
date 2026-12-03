"use client";

import { useActionState } from "react";
import { Komunikat } from "@/components/Komunikat";

type Stan = { blad?: string; ok?: string };

/** Formularz z akcją serwera, przyciskiem zapisu i komunikatem o wyniku. */
export function FormularzAkcji({
  akcja,
  przycisk,
  children,
  className = "flex flex-col gap-3",
  encType,
}: {
  akcja: (stan: Stan, fd: FormData) => Promise<Stan>;
  przycisk: string;
  children: React.ReactNode;
  className?: string;
  encType?: "multipart/form-data";
}) {
  const [stan, wykonaj, trwa] = useActionState<Stan, FormData>(akcja, {});
  return (
    <form action={wykonaj} className={className} encType={encType}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="przycisk" disabled={trwa}>
          {trwa ? "Zapisuję…" : przycisk}
        </button>
        {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
        {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
      </div>
    </form>
  );
}
