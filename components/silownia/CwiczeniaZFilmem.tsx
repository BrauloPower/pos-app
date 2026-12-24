"use client";

import { useState } from "react";
import { ListaCwiczen } from "@/components/plan/ListaCwiczen";
import type { Cwiczenie as WierszPlanu } from "@/lib/plan/cwiczenia";
import { pelnaNazwa, type Cwiczenie } from "@/lib/silownia/cwiczenia";
import { KartaCwiczenia } from "./KartaCwiczenia";
import { Okno } from "./Okno";

/** Lista ćwiczeń z planu; kliknięcie nazwy otwiera film, technikę i typowe błędy. */
export function CwiczeniaZFilmem({ lista, biblioteka }: { lista: WierszPlanu[]; biblioteka: Cwiczenie[] }) {
  const [id, setId] = useState<string | null>(null);
  const c = biblioteka.find((x) => x.id === id);
  return (
    <>
      <ListaCwiczen lista={lista.map((w) => (w.cw && !biblioteka.some((x) => x.id === w.cw) ? { ...w, cw: undefined, nr: w.nr ?? "•" } : w))} otworz={setId} />
      {c && (
        <Okno tytul={pelnaNazwa(c)} zamknij={() => setId(null)} szerokosc="max-w-5xl">
          <KartaCwiczenia key={c.id} cwiczenie={c} latwiejsze={biblioteka.find((x) => x.id === c.easier_exercise_id)} trudniejsze={biblioteka.find((x) => x.id === c.harder_exercise_id)} otworz={setId} bezNaglowka />
        </Okno>
      )}
    </>
  );
}
