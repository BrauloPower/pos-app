"use client";

import { useEffect, useRef, useState } from "react";
import type { StanPlanu } from "@/lib/plan/stan-planu";

export type ZawodnikNaLiscie = { id: string; nazwa: string; polaczony: boolean; stan: StanPlanu };

const KOLOR: Record<StanPlanu["kolor"], string> = { zielony: "#3DD68C", szary: "#9DB2C1", czerwony: "#FF5C5C" };

function Kropka({ kolor }: { kolor: StanPlanu["kolor"] }) {
  return <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: KOLOR[kolor] }} />;
}

/** Lista zawodników z kropką stanu planu. */
export function WyborZawodnika({ zawodnicy, wybrany, wybierz }: { zawodnicy: ZawodnikNaLiscie[]; wybrany: string; wybierz: (id: string) => void }) {
  const [otwarte, setOtwarte] = useState(false);
  const ramka = useRef<HTMLDivElement>(null);
  const przycisk = useRef<HTMLButtonElement>(null);
  const z = zawodnicy.find((x) => x.id === wybrany);

  useEffect(() => {
    if (!otwarte) return;
    ramka.current?.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
    const poza = (e: PointerEvent) => {
      if (!ramka.current?.contains(e.target as Node)) setOtwarte(false);
    };
    document.addEventListener("pointerdown", poza);
    return () => document.removeEventListener("pointerdown", poza);
  }, [otwarte]);

  const klawisz = (e: React.KeyboardEvent) => {
    if (!otwarte) return;
    if (e.key === "Escape") {
      setOtwarte(false);
      przycisk.current?.focus();
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const lista = [...(ramka.current?.querySelectorAll<HTMLElement>("li button") ?? [])];
      const i = lista.indexOf(document.activeElement as HTMLElement);
      lista[Math.min(Math.max(i + (e.key === "ArrowDown" ? 1 : -1), 0), lista.length - 1)]?.focus();
    }
  };

  return (
    <div ref={ramka} className="relative" onKeyDown={klawisz}>
      <button
        ref={przycisk}
        type="button"
        className="pole flex w-auto min-w-36 md:min-w-44 items-center gap-2 py-1.5 text-left font-bold"
        aria-expanded={otwarte}
        aria-label={`Zawodnik: ${z?.nazwa ?? ""}, ${z?.stan.opis ?? ""}. Zmień`}
        title={z?.stan.opis}
        onClick={() => setOtwarte(!otwarte)}
      >
        {z && <Kropka kolor={z.stan.kolor} />}
        <span className="min-w-0 flex-1 truncate">{z?.nazwa}</span>
        <span aria-hidden className="text-szary">
          ▾
        </span>
      </button>
      {otwarte && (
        <div className="absolute top-full left-0 z-30 mt-1 w-80 max-w-[calc(100vw-2rem)] rounded-md bg-panel shadow-karta">
          <ul className="m-0 max-h-[60dvh] list-none overflow-y-auto p-1" aria-label="Zawodnicy">
            {zawodnicy.map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  aria-current={x.id === wybrany}
                  className={`flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm hover:bg-blekit focus-visible:bg-blekit ${x.id === wybrany ? "bg-tlo font-bold" : ""}`}
                  onClick={() => {
                    setOtwarte(false);
                    if (x.id !== wybrany) wybierz(x.id);
                  }}
                >
                  <Kropka kolor={x.stan.kolor} />
                  <span className="min-w-0 flex-1 truncate">{x.nazwa}</span>
                  <span className="shrink-0 text-[12px] font-normal text-szary">{x.stan.opis}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
