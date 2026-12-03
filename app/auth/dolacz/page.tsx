"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

// Powrót z linku w e-mailu w domyślnych szablonach Supabase (zaproszenie, ponowny link).
// Supabase przekazuje sesję w części adresu po „#”, której serwer nie widzi,
// dlatego odbieramy ją tutaj, w przeglądarce, i zapisujemy w ciasteczkach.
export default function Dolacz() {
  const [blad, setBlad] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    const typ = hash.get("type") ?? query.get("type");
    const code = query.get("code");
    const supabase = createClient();

    async function zaloguj() {
      if (accessToken && refreshToken) {
        const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        if (error) return setBlad(true);
      } else if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) return setBlad(true);
      } else {
        return setBlad(true);
      }
      // Wyczyść tokeny z paska adresu i przejdź dalej.
      window.history.replaceState(null, "", "/auth/dolacz");
      window.location.replace(typ === "invite" ? "/ustaw-haslo?powitanie=1" : typ === "recovery" ? "/ustaw-haslo" : "/");
    }
    zaloguj();
  }, []);

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 text-center">
      {blad ? (
        <div className="flex flex-col items-center gap-3">
          <h1 className="m-0 text-xl font-extrabold">Link wygasł lub został już użyty</h1>
          <p className="m-0 text-sm text-szary">Poproś trenera o nowe zaproszenie albo zaloguj się linkiem z e-maila.</p>
          <a href="/login" className="przycisk">
            Przejdź do logowania
          </a>
        </div>
      ) : (
        <p className="m-0 text-sm text-szary">Logowanie…</p>
      )}
    </main>
  );
}
