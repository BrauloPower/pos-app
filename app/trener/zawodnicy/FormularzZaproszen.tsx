"use client";

import { useActionState, useState } from "react";
import { Komunikat } from "@/components/Komunikat";
import { zapros, type StanZaproszen } from "./actions";

export function FormularzZaproszen({ zawodnicy }: { zawodnicy: { id: string; nazwa: string }[] }) {
  const [rola, setRola] = useState<"athlete" | "sc_coach">("athlete");
  const [stan, akcja, wysyla] = useActionState<StanZaproszen, FormData>(zapros, {});

  return (
    <form action={akcja} className="flex flex-col gap-3">
      <fieldset className="m-0 flex flex-wrap gap-2 border-0 p-0">
        <legend className="mb-2 text-sm font-semibold">Kogo zapraszasz?</legend>
        {(
          [
            ["athlete", "Zawodników"],
            ["sc_coach", "Trenera motorycznego"],
          ] as const
        ).map(([r, etykieta]) => (
          <label
            key={r}
            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-bold ${
              rola === r ? "bg-atrament text-white" : "bg-[#EEF3F7]"
            }`}
          >
            <input
              type="radio"
              name="rola"
              value={r}
              checked={rola === r}
              onChange={() => setRola(r)}
              className="sr-only"
            />
            {etykieta}
          </label>
        ))}
      </fieldset>

      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Adresy e-mail
        <textarea
          name="emaile"
          rows={4}
          required
          placeholder={"anna.kowalska@example.com\nmichal.nowak@example.com"}
          className="pole resize-y font-mono"
        />
        <span className="text-xs font-normal text-szary">
          Jeden lub wiele – oddziel nową linią, przecinkiem albo spacją. Możesz wkleić listę z arkusza.
        </span>
      </label>

      {rola === "sc_coach" && (
        <fieldset className="m-0 flex flex-col gap-2 rounded-2xl border border-ramka p-3.5">
          <legend className="px-1 text-sm font-semibold">Zawodnicy, których zobaczy</legend>
          {zawodnicy.length === 0 ? (
            <p className="m-0 text-sm text-szary">Brak zawodników – możesz przypisać ich później.</p>
          ) : (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {zawodnicy.map((z) => (
                <label key={z.id} className="flex min-h-9 items-center gap-2 text-sm">
                  <input type="checkbox" name="athlete_ids" value={z.id} className="size-4 accent-akcent" />
                  {z.nazwa}
                </label>
              ))}
            </div>
          )}
        </fieldset>
      )}

      <p className="m-0 text-xs text-szary">
        Pakiet i grupy przypiszesz po uruchomieniu płatności (Etap 5) i grup (Etap 4).
      </p>

      <button type="submit" className="przycisk-akcent self-start" disabled={wysyla}>
        {wysyla ? "Wysyłam…" : "Wyślij zaproszenia"}
      </button>

      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
      {stan.wyniki && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm" aria-live="polite">
          {stan.wyniki.map((w) => (
            <li key={w.email} className="flex justify-between gap-3 rounded-xl bg-tlo-pole px-3 py-2">
              <span className="font-mono text-xs">{w.email}</span>
              <span className={`font-semibold ${w.ok ? "text-ok" : "text-ostrzezenie"}`}>{w.info}</span>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
