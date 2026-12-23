"use client";

import { useState } from "react";
import { Rozmowa } from "@/components/ai/Rozmowa";
import type { PropozycjaTreningu } from "@/lib/ai/typy";

const PODPOWIEDZI = [
  { etykieta: "Rower: VO2max w 75 min", tekst: "Rower, 75 minut, praca nad VO2max. Zaproponuj interwały, które da się utrzymać w dobrej jakości, i opisz, czego pilnować." },
  { etykieta: "Bieg: próg na tempie", tekst: "Bieg progowy, około godziny, na tempie. Rozpisz rozgrzewkę, część główną i schłodzenie." },
  { etykieta: "Pływanie: CSS 3 km", tekst: "Pływanie około 3 km, praca w okolicy tempa progowego, z ćwiczeniami technicznymi w rozgrzewce." },
];

/** Okno biblioteki: trener opisuje pomysł, agent dyskutuje i rozpisuje trening na schodkach. */
export function TreningZOpisu({ zawodnicy, poczatkowy, otworz, zamknij }: { zawodnicy: { id: string; nazwa: string }[]; poczatkowy: string | null; otworz: (t: PropozycjaTreningu) => void; zamknij: () => void }) {
  const [id, setId] = useState(poczatkowy ?? "");
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-lg font-extrabold">Trening z opisu (AI)</h2>
        <button type="button" className="px-2 text-xl leading-none text-szary" onClick={zamknij} aria-label="Zamknij">
          ×
        </button>
      </div>
      <label className="flex flex-col gap-0.5">
        <span className="etykieta">Dla kogo (progi i pamięć o zawodniku)</span>
        <select className="pole" value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Szablon dla wszystkich, w % progu</option>
          {zawodnicy.map((z) => (
            <option key={z.id} value={z.id}>
              {z.nazwa}
            </option>
          ))}
        </select>
      </label>
      <Rozmowa
        key={id}
        className="flex-1"
        zawodnikId={id || null}
        tryb="trening"
        podpowiedzi={PODPOWIEDZI}
        zacheta="Opisz pomysł własnymi słowami: dyscyplina, cel, czas, co ma być w środku i czy na mocy, tętnie czy tempie. Asystent powie, co by poprawił, i rozpisze trening."
        otworzTrening={otworz}
      />
    </div>
  );
}
