"use client";

import { useActionState } from "react";
import { Komunikat } from "@/components/Komunikat";
import { ustawHaslo, type StanHasla } from "./actions";

export function FormularzHasla({ dalej }: { dalej: string }) {
  const [stan, akcja, zapisuje] = useActionState<StanHasla, FormData>(ustawHaslo, {});
  return (
    <form action={akcja} className="flex flex-col gap-3">
      <input type="hidden" name="dalej" value={dalej} />
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Hasło (min. 10 znaków)
        <input name="haslo" type="password" autoComplete="new-password" minLength={10} required className="pole" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Powtórz hasło
        <input name="powtorz" type="password" autoComplete="new-password" minLength={10} required className="pole" />
      </label>
      <button type="submit" className="przycisk w-full" disabled={zapisuje}>
        {zapisuje ? "Zapisuję…" : "Ustaw hasło i przejdź dalej"}
      </button>
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
    </form>
  );
}
