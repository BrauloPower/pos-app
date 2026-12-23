"use client";

import { useState } from "react";
import { zmienZgode } from "@/app/zawodnik/konto/actions";
import { KorzysciZgody } from "@/components/TrescZgody";
import { ZGODY } from "@/lib/zgody";

const Odpowiedz = ({ udziel, klasa, children }: { udziel: boolean; klasa: string; children: string }) => (
  <form action={zmienZgode}>
    <input type="hidden" name="typ" value="ai" />
    <input type="hidden" name="udziel" value={String(udziel)} />
    <button type="submit" className={klasa}>
      {children}
    </button>
  </form>
);

/**
 * Pytanie zawodnika o zgodę na asystenta. Niczego nie blokuje; „Nie, dziękuję” zapisuje odmowę i pytanie nie wraca.
 * Na początku widać same korzyści. Zgodę zapisuje dopiero drugi przycisk, pod zdaniem o danych:
 * dane o zdrowiu wymagają zgody świadomej, więc nie skracaj tego do jednego kliknięcia.
 */
export function PytanieOZgode() {
  const [krok, setKrok] = useState<"start" | "zgoda" | "wiecej">("start");
  const { tytul, tresc, szczegoly } = ZGODY.ai;
  return (
    <section className="karta flex flex-col gap-3" aria-label={tytul}>
      <h2 className="m-0 text-lg font-extrabold">{tytul}</h2>
      <KorzysciZgody typ="ai" />
      {krok === "start" ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="przycisk" onClick={() => setKrok("zgoda")}>
            Zgadzam się
          </button>
          <button type="button" className="przycisk-jasny" onClick={() => setKrok("wiecej")}>
            Czytaj więcej
          </button>
        </div>
      ) : (
        <>
          <p className="m-0 text-[13px] leading-relaxed" role="status">
            {tresc}
          </p>
          {krok === "wiecej" ? (
            <p className="m-0 text-xs leading-relaxed text-szary">{szczegoly}</p>
          ) : (
            <button type="button" className="self-start text-xs font-semibold text-szary underline" onClick={() => setKrok("wiecej")}>
              Czytaj więcej
            </button>
          )}
          <div className="flex flex-wrap gap-2">
            <Odpowiedz udziel klasa="przycisk">
              Potwierdzam zgodę
            </Odpowiedz>
            <Odpowiedz udziel={false} klasa="przycisk-jasny">
              Nie, dziękuję
            </Odpowiedz>
          </div>
        </>
      )}
    </section>
  );
}
