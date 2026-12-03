"use client";

import { useActionState } from "react";
import { Komunikat } from "@/components/Komunikat";
import { zapiszNotatke } from "./actions";

const SKALA = ["bardzo źle", "słabo", "przeciętnie", "dobrze", "bardzo dobrze"];

export function FormularzNotatki({ tagi }: { tagi: string[] }) {
  const [stan, wykonaj, trwa] = useActionState(zapiszNotatke, {});
  return (
    <form action={wykonaj} className="karta flex flex-col gap-4">
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 font-bold">Jak się czułeś/aś w tym tygodniu?</legend>
        <div className="grid grid-cols-5 gap-1.5">
          {SKALA.map((s, i) => (
            <label key={s} className="flex cursor-pointer flex-col items-center gap-1 rounded-2xl border border-ramka p-2 text-center has-[:checked]:border-glowny has-[:checked]:bg-blekit">
              <input type="radio" name="wellbeing" value={i + 1} className="sr-only" required />
              <span className="text-lg font-extrabold">{i + 1}</span>
              <span className="text-[10px] leading-tight text-szary">{s}</span>
            </label>
          ))}
        </div>
        <textarea name="wellbeing_text" className="pole min-h-16" placeholder="Zmęczenie, sen, zdrowie, praca… (opcjonalnie)" maxLength={2000} />
      </fieldset>

      <label className="flex flex-col gap-2">
        <span className="font-bold">Jak poszła realizacja planu?</span>
        <textarea name="realization_text" className="pole min-h-20" required maxLength={2000} placeholder="Co się udało, co nie i dlaczego" />
      </label>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 font-bold">Plany na kolejny tydzień</legend>
        {tagi.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {tagi.map((t) => (
              <label key={t} className="znaczek cursor-pointer border border-ramka bg-white py-2 text-atrament has-[:checked]:border-glowny has-[:checked]:bg-blekit">
                <input type="checkbox" name="next_week_tags" value={t} className="sr-only" />
                {t}
              </label>
            ))}
          </div>
        )}
        <textarea name="next_week_text" className="pole min-h-16" placeholder="Wyjazdy, praca, dostępność, prośby do trenera (opcjonalnie)" maxLength={2000} />
      </fieldset>

      <button type="submit" className="przycisk" disabled={trwa}>
        {trwa ? "Zapisuję…" : "Wyślij notatkę"}
      </button>
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
    </form>
  );
}
