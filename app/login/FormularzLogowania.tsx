"use client";

import { useActionState, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Komunikat } from "@/components/Komunikat";
import { resetujHaslo, wyslijLink, zalogujHaslem, type StanLogowania } from "./actions";

type Tryb = "link" | "haslo" | "reset";

export function FormularzLogowania({ google, apple }: { google: boolean; apple: boolean }) {
  const [tryb, setTryb] = useState<Tryb>("link");
  const [stanLink, akcjaLink, wysylaLink] = useActionState<StanLogowania, FormData>(wyslijLink, {});
  const [stanHaslo, akcjaHaslo, logujeHaslo] = useActionState<StanLogowania, FormData>(zalogujHaslem, {});
  const [stanReset, akcjaReset, wysylaReset] = useActionState<StanLogowania, FormData>(resetujHaslo, {});
  const [bladOAuth, setBladOAuth] = useState<string | null>(null);

  async function oauth(provider: "google" | "apple") {
    setBladOAuth(null);
    const { error } = await createClient().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setBladOAuth("Nie udało się rozpocząć logowania. Spróbuj innej metody.");
  }

  return (
    <div className="karta flex flex-col gap-4">
      {(google || apple) && (
        <div className="flex flex-col gap-2">
          {google && (
            <button type="button" className="przycisk-jasny w-full" onClick={() => oauth("google")}>
              Zaloguj przez Google
            </button>
          )}
          {apple && (
            <button type="button" className="przycisk-jasny w-full" onClick={() => oauth("apple")}>
              Zaloguj przez Apple
            </button>
          )}
          {bladOAuth && <Komunikat rodzaj="blad">{bladOAuth}</Komunikat>}
          <div className="flex items-center gap-3 text-xs text-szary">
            <span className="h-px flex-1 bg-linia" /> lub <span className="h-px flex-1 bg-linia" />
          </div>
        </div>
      )}

      <div role="tablist" aria-label="Sposób logowania" className="grid grid-cols-2 gap-1 rounded-full bg-tlo p-1">
        {(
          [
            ["link", "Link na e-mail"],
            ["haslo", "Hasło"],
          ] as const
        ).map(([t, etykieta]) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tryb === t || (t === "haslo" && tryb === "reset")}
            onClick={() => setTryb(t)}
            className={`min-h-11 rounded-full text-sm font-bold ${
              tryb === t || (t === "haslo" && tryb === "reset") ? "bg-white shadow-sm" : "text-szary"
            }`}
          >
            {etykieta}
          </button>
        ))}
      </div>

      {tryb === "link" && (
        <form action={akcjaLink} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            E-mail
            <input name="email" type="email" autoComplete="email" required className="pole" />
          </label>
          <button type="submit" className="przycisk w-full" disabled={wysylaLink}>
            {wysylaLink ? "Wysyłam…" : "Wyślij link do logowania"}
          </button>
          {stanLink.blad && <Komunikat rodzaj="blad">{stanLink.blad}</Komunikat>}
          {stanLink.info && <Komunikat rodzaj="ok">{stanLink.info}</Komunikat>}
        </form>
      )}

      {tryb === "haslo" && (
        <form action={akcjaHaslo} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            E-mail
            <input name="email" type="email" autoComplete="email" required className="pole" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Hasło
            <input name="haslo" type="password" autoComplete="current-password" required className="pole" />
          </label>
          <button type="submit" className="przycisk w-full" disabled={logujeHaslo}>
            {logujeHaslo ? "Loguję…" : "Zaloguj"}
          </button>
          {stanHaslo.blad && <Komunikat rodzaj="blad">{stanHaslo.blad}</Komunikat>}
          <button type="button" className="self-center text-sm font-semibold text-glowny" onClick={() => setTryb("reset")}>
            Nie pamiętasz hasła?
          </button>
        </form>
      )}

      {tryb === "reset" && (
        <form action={akcjaReset} className="flex flex-col gap-3">
          <p className="m-0 text-sm text-szary">Wyślemy link, przez który ustawisz nowe hasło.</p>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            E-mail
            <input name="email" type="email" autoComplete="email" required className="pole" />
          </label>
          <button type="submit" className="przycisk w-full" disabled={wysylaReset}>
            {wysylaReset ? "Wysyłam…" : "Wyślij link"}
          </button>
          {stanReset.blad && <Komunikat rodzaj="blad">{stanReset.blad}</Komunikat>}
          {stanReset.info && <Komunikat rodzaj="ok">{stanReset.info}</Komunikat>}
          <button type="button" className="self-center text-sm font-semibold text-glowny" onClick={() => setTryb("haslo")}>
            Wróć do logowania
          </button>
        </form>
      )}
    </div>
  );
}
