"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { Komunikat } from "@/components/Komunikat";

type Stan = { blad?: string; ok?: string };

/**
 * Formularz z akcją serwera, przyciskiem zapisu i komunikatem o wyniku.
 * React po akcji czyści formularz, a listy wyboru wracają wtedy do wartości sprzed zapisu.
 * W formularzach edycji ustaw `zachowaj`: pola zostają takie, jak je wpisano (czyścimy tylko klucze i hasła).
 */
export function FormularzAkcji({
  akcja,
  przycisk,
  children,
  className = "flex flex-col gap-3",
  encType,
  zachowaj = false,
}: {
  akcja: (stan: Stan, fd: FormData) => Promise<Stan>;
  przycisk: string;
  children: React.ReactNode;
  className?: string;
  encType?: "multipart/form-data";
  zachowaj?: boolean;
}) {
  const [stan, wykonaj, trwa] = useActionState<Stan, FormData>(akcja, {});
  const formularz = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (zachowaj && stan.ok) formularz.current?.querySelectorAll<HTMLInputElement>("input[type=password]").forEach((p) => (p.value = ""));
  }, [zachowaj, stan]);
  const wyslij = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => wykonaj(fd));
  };
  return (
    <form ref={formularz} action={wykonaj} onSubmit={zachowaj ? wyslij : undefined} className={className} encType={encType}>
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
