"use client";

import { useEffect, useState } from "react";
import { adresTreningu, type PaczkaTreningu } from "@/lib/silownia/trening";
import { zapamietanyPlan } from "./schowekTreningu";
import { TreningSilowy } from "./TreningSilowy";
import { WysylkaTreningow } from "./WysylkaTreningow";

/** Trening wczytany z pamięci telefonu. */
export function TreningBezSieci() {
  const [p, setP] = useState<PaczkaTreningu | null | undefined>(undefined);
  useEffect(() => {
    const plan = zapamietanyPlan();
    setP(plan && location.pathname === adresTreningu(plan.sesja, plan.tydzien) ? plan : null);
  }, []);
  if (p === undefined) return null;
  if (!p)
    return (
      <section className="karta flex flex-col gap-3">
        <h1 className="naglowek">Brak połączenia z internetem</h1>
        <p className="m-0 text-sm text-szary">Tego treningu nie ma w pamięci telefonu. Otwórz go, gdy będzie zasięg, a potem zadziała też bez niego.</p>
        <button type="button" className="przycisk self-start" onClick={() => location.reload()}>
          Spróbuj ponownie
        </button>
      </section>
    );
  return (
    <>
      <WysylkaTreningow zawodnik={p.zawodnik} />
      <TreningSilowy paczka={p} bezSieci />
    </>
  );
}
