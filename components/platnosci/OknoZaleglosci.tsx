"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Okno o zaległej płatności – raz przy każdym uruchomieniu aplikacji. */
export function OknoZaleglosci({ kwota, od }: { kwota: string; od: string }) {
  const [widoczne, setWidoczne] = useState(false);
  useEffect(() => {
    try {
      if (!sessionStorage.getItem("pos-zaleglosc")) setWidoczne(true);
    } catch {
      setWidoczne(true);
    }
  }, []);
  if (!widoczne) return null;
  const zamknij = () => {
    try {
      sessionStorage.setItem("pos-zaleglosc", "1");
    } catch {}
    setWidoczne(false);
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-atrament/40 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-2xl">
        <h2 className="m-0 text-lg font-extrabold text-ostrzezenie">Zaległa płatność</h2>
        <p className="mt-2 mb-3 text-sm">
          Masz nieopłacone należności na <b>{kwota}</b> (termin minął {od}). Po miesiącu od terminu aplikacja zostanie zablokowana do czasu
          zapłaty.
        </p>
        <div className="flex gap-2">
          <Link href="/zawodnik/pakiet" onClick={zamknij} className="przycisk-akcent no-underline">
            Zapłać teraz
          </Link>
          <button type="button" className="przycisk-jasny" onClick={zamknij}>
            Później
          </button>
        </div>
      </div>
    </div>
  );
}
