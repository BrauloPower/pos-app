"use client";

import { useActionState } from "react";
import { Komunikat } from "@/components/Komunikat";
import { SzczegolyZgody, TrescZgody } from "@/components/TrescZgody";
import { DYSCYPLINY } from "@/lib/moduly";
import { ZGODY, zgodyDlaRoli } from "@/lib/zgody";
import type { Rola } from "@/lib/types";
import { zakonczOnboarding, type StanOnboardingu } from "./actions";

export function FormularzOnboardingu({
  rola,
  email,
  regulaminUrl,
  prywatnoscUrl,
}: {
  rola: Rola;
  email: string;
  regulaminUrl: string;
  prywatnoscUrl: string;
}) {
  const [stan, akcja, zapisuje] = useActionState<StanOnboardingu, FormData>(zakonczOnboarding, {});
  const zawodnik = rola === "athlete";
  const linki: Record<string, string> = { terms: regulaminUrl, privacy: prywatnoscUrl };

  return (
    <form action={akcja} className="flex flex-col gap-5">
      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek text-lg">Twoje dane</h2>
        <p className="m-0 text-sm text-szary">{email}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Imię
            <input name="first_name" required autoComplete="given-name" className="pole" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Nazwisko
            <input name="last_name" required autoComplete="family-name" className="pole" />
          </label>
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Telefon (opcjonalnie)
          <input name="phone" type="tel" autoComplete="tel" className="pole" />
        </label>
      </section>

      {zawodnik && (
        <section className="karta flex flex-col gap-3">
          <h2 className="naglowek text-lg">Trening</h2>
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 text-sm font-semibold">Dyscypliny</legend>
            <div className="flex flex-wrap gap-2">
              {DYSCYPLINY.map((d) => (
                <label
                  key={d.klucz}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-tlo px-4 text-sm font-semibold has-[:checked]:bg-wybrany has-[:checked]:text-white"
                >
                  <input type="checkbox" name="sports" value={d.klucz} className="accent-akcent" />
                  {d.nazwa}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Data urodzenia
              <input name="birth_date" type="date" className="pole" />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Płeć
              <select name="sex" className="pole" defaultValue="">
                <option value="">Nie podaję</option>
                <option value="K">Kobieta</option>
                <option value="M">Mężczyzna</option>
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Miasto (opcjonalnie)
            <input name="city" className="pole" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Twoje cele na sezon (opcjonalnie)
            <textarea name="goals" rows={3} className="pole resize-y" />
          </label>
        </section>
      )}

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek text-lg">Zgody</h2>
        {zgodyDlaRoli(rola).map((t) => {
          const z = ZGODY[t];
          const wymagana = z.wymagana(rola);
          return (
            <div key={t} className="flex flex-col gap-2 rounded-2xl bg-tlo-pole p-3.5 text-sm">
              <label className="flex items-start gap-3">
                <input type="checkbox" name={`zgoda_${t}`} required={wymagana} className="mt-1 size-5 shrink-0 accent-akcent" />
                <span className="flex flex-col gap-1">
                  <span className="font-bold">
                    {z.tytul}
                    {wymagana ? <span className="text-ostrzezenie"> *</span> : null}
                  </span>
                  <TrescZgody typ={t} />
                  {linki[t] ? (
                    <a href={linki[t]} target="_blank" rel="noreferrer" className="font-semibold">
                      Przeczytaj dokument
                    </a>
                  ) : null}
                </span>
              </label>
              <SzczegolyZgody typ={t} />
            </div>
          );
        })}
        <p className="m-0 text-xs text-szary">* zgoda wymagana do korzystania z aplikacji</p>
      </section>

      {zawodnik && (
        <p className="m-0 text-xs text-szary">
          Połączenie z intervals.icu, powiadomienia i płatność skonfigurujesz w kolejnych krokach, gdy będą dostępne.
        </p>
      )}

      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
      <button type="submit" className="przycisk-akcent w-full" disabled={zapisuje}>
        {zapisuje ? "Zapisuję…" : "Zapisz i przejdź do aplikacji"}
      </button>
    </form>
  );
}
