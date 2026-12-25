"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { oznaczPrzeczytane, wczytajRozmowe } from "@/app/silownia/ocena-actions";
import { jestOcena, opisRpe, skrotOceny, zlaSesja, type OcenaSesji, type RozmowaTreningu, type UwagaDoOdpowiedzi, type UwagiSesji } from "@/lib/silownia/ocena";
import { Okno } from "./Okno";
import { Rozmowa, TekstZLinkami } from "./Rozmowa";

/** Samopoczucie, RPE z opisem i uwaga zawodnika w pełnym brzmieniu. */
export function OcenaZawodnika({ ocena: o }: { ocena: OcenaSesji }) {
  if (!jestOcena(o)) return null;
  return (
    <div className="flex flex-col gap-1 text-sm">
      {skrotOceny(o) && (
        <p className="m-0">
          <b className={`inline-block first-letter:uppercase ${zlaSesja(o) ? "text-ostrzezenie" : ""}`}>{skrotOceny(o)}</b>
          {o.rpe !== null && <span className="text-szary"> – {opisRpe(o.rpe)}</span>}
        </p>
      )}
      {o.uwaga && (
        <p className="m-0 whitespace-pre-line italic [overflow-wrap:anywhere]">
          „<TekstZLinkami tekst={o.uwaga} />”
        </p>
      )}
    </div>
  );
}

/** Rozmowa po stronie trenera; „Przeczytane” zamyka uwagę, na którą nie trzeba odpisywać. */
export function RozmowaTrenera({ wpis, odpowiedzi, czeka, gotowe }: { wpis: string; odpowiedzi: RozmowaTreningu["odpowiedzi"]; czeka: boolean; gotowe?: () => void }) {
  const router = useRouter();
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  const dalej = () => {
    router.refresh();
    gotowe?.();
  };
  return (
    <>
      <Rozmowa wpis={wpis} odpowiedzi={odpowiedzi} etykieta="Odpowiedź dla zawodnika" poWyslaniu={dalej} />
      {czeka && (
        <button
          type="button"
          className="min-h-9 self-start text-[13px] font-semibold text-glowny"
          disabled={trwa}
          onClick={() =>
            start(async () => {
              const w = await oznaczPrzeczytane(wpis).catch(() => ({ blad: "Brak połączenia. Spróbuj ponownie." }));
              if (w.blad) return setBlad(w.blad);
              dalej();
            })
          }
        >
          Przeczytane, bez odpowiedzi
        </button>
      )}
      {blad && (
        <p role="alert" className="m-0 text-sm font-semibold text-ostrzezenie">
          {blad}
        </p>
      )}
    </>
  );
}

/** Ocena i uwaga pod treningiem w kalendarzu. Rozmowa otwiera się w oknie. */
export function UwagiPodTreningiem({ uwagi: u, tytul }: { uwagi: UwagiSesji; tytul: string }) {
  const [otwarte, setOtwarte] = useState(false);
  return (
    <div className="flex flex-col gap-0.5 text-[12px] leading-tight">
      {skrotOceny(u.ocena) && (
        <span title="Samopoczucie przed treningiem (10 = najlepsze) i RPE" className={zlaSesja(u.ocena) ? "font-bold text-ostrzezenie" : "text-szary"}>
          {skrotOceny(u.ocena).replace("samopoczucie", "samop.")}
        </span>
      )}
      {u.ocena.uwaga && <span className="line-clamp-3 whitespace-pre-line italic [overflow-wrap:anywhere]">„{u.ocena.uwaga}”</span>}
      <button type="button" className={`min-h-6 self-start font-bold ${u.czeka ? "text-ostrzezenie" : "text-glowny"}`} onClick={() => setOtwarte(true)}>
        {u.czeka ? "odpowiedz" : u.odpowiedzi ? `rozmowa (${u.odpowiedzi})` : "napisz"}
      </button>
      {otwarte && <OknoRozmowy wpis={u.wpis} tytul={tytul} zamknij={() => setOtwarte(false)} />}
    </div>
  );
}

function OknoRozmowy({ wpis, tytul, zamknij }: { wpis: string; tytul: string; zamknij: () => void }) {
  const [r, setR] = useState<RozmowaTreningu | null>(null);
  const [blad, setBlad] = useState("");
  useEffect(() => {
    let aktualne = true;
    wczytajRozmowe(wpis)
      .then((x) => aktualne && ("blad" in x ? setBlad(x.blad) : setR(x)))
      .catch(() => aktualne && setBlad("Brak połączenia. Zamknij okno i spróbuj ponownie."));
    return () => {
      aktualne = false;
    };
  }, [wpis]);
  // karta treningu przycina zawartość i ma własne kliknięcia, dlatego okno jest poza nią
  return createPortal(
    <div onClick={(e) => e.stopPropagation()} onDragStart={(e) => e.stopPropagation()}>
      <Okno tytul={tytul} zamknij={zamknij}>
        {blad ? (
          <p role="alert" className="m-0 text-sm font-semibold text-ostrzezenie">
            {blad}
          </p>
        ) : r ? (
          <>
            {jestOcena(r.ocena) ? <OcenaZawodnika ocena={r.ocena} /> : <p className="m-0 text-sm text-szary">Zawodnik nie ocenił tego treningu.</p>}
            <RozmowaTrenera wpis={wpis} odpowiedzi={r.odpowiedzi} czeka={r.czeka} gotowe={zamknij} />
          </>
        ) : (
          <p className="m-0 text-sm text-szary">Wczytuję…</p>
        )}
      </Okno>
    </div>,
    document.body
  );
}

/** Uwagi, na które nikt jeszcze nie odpisał. Znikają po odpowiedzi albo oznaczeniu jako przeczytane. */
export function UwagiBezOdpowiedzi({ uwagi, baza }: { uwagi: UwagaDoOdpowiedzi[]; baza: string }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-4 p-0">
      {uwagi.map((u) => (
        <li key={u.wpis} className="flex flex-col gap-2 border-t border-linia pt-4 first:border-t-0 first:pt-0">
          <span className="flex flex-col">
            <b className="text-[15px]">{u.zawodnik}</b>
            <a href={`${baza}/silownia?p=${u.program}#wyniki`} className="text-[13px] text-szary">
              {u.trening} · {u.dzien}
            </a>
          </span>
          <OcenaZawodnika ocena={u.ocena} />
          <RozmowaTrenera wpis={u.wpis} odpowiedzi={u.odpowiedzi} czeka />
        </li>
      ))}
    </ul>
  );
}
