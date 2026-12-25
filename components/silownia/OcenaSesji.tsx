"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { oznaczPrzeczytane, zapiszOceneSesji } from "@/app/silownia/ocena-actions";
import { NowaZgodaZdrowie } from "@/components/NowaZgodaZdrowie";
import { Skala } from "@/components/ocena/OcenaTreningu";
import { jestOcena, MAKS_UWAGA, opisRpe, skrotOceny, type DaneOceny } from "@/lib/silownia/ocena";
import { Rozmowa, TekstZLinkami } from "./Rozmowa";

/** Ocena zakończonego treningu siłowego i rozmowa z trenerem. Można ją pominąć i uzupełnić później. */
export function OcenaSesji({ dane: d }: { dane: DaneOceny }) {
  const router = useRouter();
  const oceniony = jestOcena(d.ocena);
  const [edycja, setEdycja] = useState(!oceniony);
  useEffect(() => {
    if (d.nieprzeczytane) oznaczPrzeczytane(d.wpis).catch(() => {});
  }, [d.nieprzeczytane, d.wpis]);

  const formularz = d.otwarta && d.zgoda === "jest" && edycja;
  if (!oceniony && !d.odpowiedzi.length && !d.otwarta) return null;
  return (
    <>
      {(d.otwarta || d.odpowiedzi.length > 0) && d.zgoda === "stara" && (
        <NowaZgodaZdrowie wstep={d.otwarta ? "Potwierdź nową treść, żeby dodać ocenę treningu." : "Potwierdź nową treść, żeby odpisać trenerowi."} />
      )}
      {d.otwarta && d.zgoda === "brak" && !oceniony && (
        <p className="karta m-0 text-sm text-szary">
          Samopoczucie i RPE możesz podać po wyrażeniu zgody na dane o zdrowiu w zakładce <Link href="/zawodnik/konto">Konto</Link>.
        </p>
      )}
      {formularz && <Formularz d={d} poprawka={oceniony} zamknij={() => setEdycja(false)} />}
      {!formularz && d.otwarta && d.zgoda === "jest" && !oceniony && (
        <button type="button" className="przycisk-jasny self-start" onClick={() => setEdycja(true)}>
          Oceń trening
        </button>
      )}
      {(d.odpowiedzi.length > 0 || (oceniony && !formularz)) && (
        <section className="karta flex flex-col gap-3" aria-label="Ocena i rozmowa z trenerem">
          {oceniony && !formularz && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="naglowek">Twoja ocena</h2>
                {d.otwarta && d.zgoda === "jest" && (
                  <button type="button" className="min-h-9 text-[13px] font-semibold text-glowny" onClick={() => setEdycja(true)}>
                    Zmień
                  </button>
                )}
              </div>
              {skrotOceny(d.ocena) && (
                <p className="m-0 text-sm">
                  <b className="inline-block first-letter:uppercase">{skrotOceny(d.ocena)}</b>
                  {d.ocena.rpe !== null && <span className="text-szary"> – {opisRpe(d.ocena.rpe)}</span>}
                </p>
              )}
              {d.ocena.uwaga && (
                <p className="m-0 text-sm whitespace-pre-line italic [overflow-wrap:anywhere]">
                  „<TekstZLinkami tekst={d.ocena.uwaga} />”
                </p>
              )}
            </div>
          )}
          {/* odpowiedź trenera widać zawsze, a pisać można dopiero po zgodzie */}
          <Rozmowa wpis={d.wpis} odpowiedzi={d.odpowiedzi} tylkoOdczyt={d.zgoda !== "jest"} etykieta={d.odpowiedzi.length ? "Odpisz trenerowi" : "Dopisz coś dla trenera"} poWyslaniu={() => router.refresh()} />
        </section>
      )}
    </>
  );
}

function Formularz({ d, poprawka, zamknij }: { d: DaneOceny; poprawka: boolean; zamknij: () => void }) {
  const router = useRouter();
  const [samopoczucie, setSamopoczucie] = useState(d.ocena.samopoczucie);
  const [rpe, setRpe] = useState(d.ocena.rpe === null ? null : Math.round(d.ocena.rpe));
  const [uwaga, setUwaga] = useState(d.ocena.uwaga ?? "");
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  const zapisz = () =>
    start(async () => {
      try {
        const w = await zapiszOceneSesji({ wpis: d.wpis, samopoczucie, rpe, uwaga });
        setBlad(w.blad ?? "");
        if (w.blad) return;
        router.refresh();
        zamknij();
      } catch {
        setBlad("Brak połączenia. Ocena nie jest zapisana, spróbuj ponownie.");
      }
    });
  return (
    <section className="karta flex flex-col gap-4" aria-label="Ocena treningu">
      <h2 className="naglowek">{poprawka ? "Zmień ocenę" : "Jak poszło?"}</h2>
      <Skala tytul="Samopoczucie przed treningiem" od="fatalne" doo="świetne" wartosc={samopoczucie} zmien={setSamopoczucie} />
      <div className="flex flex-col gap-1.5">
        <Skala tytul="RPE – jak ciężki był trening" od="odpoczynek" doo="maksimum" wartosc={rpe} zmien={setRpe} odwrotnie />
        <p role="status" className="m-0 min-h-5 text-[13px]">
          {rpe !== null && (
            <>
              <b>{rpe}</b> – {opisRpe(rpe)}
            </>
          )}
        </p>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Uwaga dla trenera
        <textarea value={uwaga} onChange={(e) => setUwaga(e.target.value)} maxLength={MAKS_UWAGA} rows={3} placeholder="Np. kolano ciągnęło w wykrokach. Możesz wkleić link do nagrania techniki." className="pole resize-none font-normal" />
      </label>
      {blad && (
        <p role="alert" className="m-0 text-sm font-semibold text-ostrzezenie">
          {blad}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className="przycisk-akcent flex-1" disabled={trwa || (samopoczucie === null && rpe === null && !uwaga.trim())} onClick={zapisz}>
          {trwa ? "Zapisuję…" : "Zapisz ocenę"}
        </button>
        <button type="button" className="przycisk-jasny" onClick={zamknij}>
          {poprawka ? "Anuluj" : "Później"}
        </button>
      </div>
    </section>
  );
}
