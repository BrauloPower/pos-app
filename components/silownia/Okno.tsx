"use client";

import { useEffect, useRef } from "react";

/** Okno na środku ekranu. Zamyka je Escape i kliknięcie obok. */
export function Okno({ tytul, zamknij, szerokosc = "max-w-xl", children }: { tytul: string; zamknij: () => void; szerokosc?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const koniec = useRef(zamknij);
  koniec.current = zamknij;
  useEffect(() => {
    const przed = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const klawisz = (e: KeyboardEvent) => e.key === "Escape" && koniec.current();
    window.addEventListener("keydown", klawisz);
    return () => {
      window.removeEventListener("keydown", klawisz);
      przed?.focus?.();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && zamknij()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={tytul} className={`flex min-h-full w-full flex-col gap-3 bg-panel p-4 shadow-2xl outline-none sm:min-h-0 sm:rounded-lg sm:p-5 ${szerokosc}`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="naglowek">{tytul}</h2>
          <button type="button" className="przycisk-jasny" onClick={zamknij}>
            Zamknij
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
