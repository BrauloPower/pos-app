"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { zapiszOcene } from "@/app/zawodnik/ocena-actions";
import { MAKS_KOMENTARZ, type Ocena } from "@/lib/ocena";

type SkrotOceny = Pick<Ocena, "feel" | "fatigue" | "comment">;

/** Barwy skali od złej do dobrej (przy zmęczeniu w odwrotnej kolejności). */
const BARWY = ["#ff6b6b", "#ff7f5e", "#ff9552", "#ffab4a", "#ffc247", "#f3d24e", "#cfdb5c", "#a5df70", "#7fe08a", "#6be0a6"];

export function Skala({ tytul, od, doo, wartosc, zmien, odwrotnie = false }: { tytul: string; od: string; doo: string; wartosc: number | null; zmien: (x: number) => void; odwrotnie?: boolean }) {
  const nazwa = useId();
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
      <legend className="mb-1.5 flex w-full items-baseline justify-between p-0 text-sm font-semibold">
        {tytul}
        <span className="font-mono text-atrament">{wartosc ? `${wartosc}/10` : ""}</span>
      </legend>
      <div className="grid grid-cols-10 gap-1">
        {BARWY.map((_, i) => {
          const x = i + 1;
          const barwa = BARWY[odwrotnie ? 9 - i : i];
          const wybrana = wartosc === x;
          return (
            <label
              key={x}
              className={`grid h-9 cursor-pointer place-items-center rounded-md font-mono text-sm font-bold has-focus-visible:outline-2 has-focus-visible:outline-white ${wybrana ? "text-ciemny" : "text-atrament"}`}
              style={{ background: wybrana ? barwa : `color-mix(in srgb, ${barwa} 24%, transparent)` }}
            >
              <input type="radio" name={nazwa} value={x} checked={wybrana} onChange={() => zmien(x)} className="sr-only" />
              {x}
            </label>
          );
        })}
      </div>
      <div className="flex justify-between text-[11px] text-szary" aria-hidden="true">
        <span>1 – {od}</span>
        <span>10 – {doo}</span>
      </div>
    </fieldset>
  );
}

/** Okienko z oceną treningu. `poTreningu` = wyskoczyło samo: wtedy obie skale są potrzebne. */
function OknoOceny({ id, nazwa, opis, ocena, poTreningu, zamknij, poZapisie }: { id: string; nazwa: string; opis: string; ocena: SkrotOceny | null; poTreningu: boolean; zamknij: () => void; poZapisie?: (o: SkrotOceny) => void }) {
  const okno = useRef<HTMLDialogElement>(null);
  const tytulId = useId();
  const [feel, setFeel] = useState(ocena?.feel ?? null);
  const [fatigue, setFatigue] = useState(ocena?.fatigue ?? null);
  const [comment, setComment] = useState(ocena?.comment ?? "");
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  useEffect(() => {
    const d = okno.current;
    if (d && !d.open) d.showModal();
  }, []);
  const gotowe = poTreningu ? feel !== null && fatigue !== null : feel !== null || fatigue !== null || comment.trim() !== "";
  const zapisz = () =>
    start(async () => {
      const w = await zapiszOcene({ activityId: id, feel, fatigue, comment });
      if (w.blad) return setBlad(w.blad);
      const tekst = comment.trim();
      if (feel !== null || fatigue !== null || tekst) poZapisie?.({ feel, fatigue, comment: tekst || null });
      zamknij();
    });
  return (
    <dialog
      ref={okno}
      aria-labelledby={tytulId}
      onClose={zamknij}
      className="m-auto mb-[max(12px,env(safe-area-inset-bottom))] w-[calc(100%-24px)] max-w-md rounded-lg border border-ramka bg-panel p-4 text-atrament shadow-2xl backdrop:bg-black/60 sm:mb-auto"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 id={tytulId} className="m-0 text-lg font-bold">
            {poTreningu ? "Jak poszedł trening?" : "Twoja ocena treningu"}
          </h2>
          <span className="text-[13px] text-szary">
            {nazwa} · {opis}
          </span>
        </div>
        <Skala tytul="Samopoczucie na treningu" od="fatalne" doo="świetne" wartosc={feel} zmien={setFeel} />
        <Skala tytul="Zmęczenie po treningu" od="świeżość" doo="skrajne" wartosc={fatigue} zmien={setFatigue} odwrotnie />
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Komentarz dla trenera
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={MAKS_KOMENTARZ}
            rows={3}
            placeholder="Np. ciężkie nogi, ostatni interwał na siłę"
            className="pole resize-none font-normal"
          />
        </label>
        {blad && (
          <p role="alert" className="m-0 text-sm font-semibold text-ostrzezenie">
            {blad}
          </p>
        )}
        <div className="flex gap-2">
          <button type="button" className="przycisk-akcent flex-1" disabled={!gotowe || trwa} onClick={zapisz}>
            {trwa ? "Zapisuję…" : "Zapisz"}
          </button>
          <button type="button" className="przycisk-jasny" onClick={() => okno.current?.close()}>
            {poTreningu ? "Później" : "Anuluj"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** „+” przy zrobionym treningu, a po ocenie jej skrót z możliwością poprawki. */
export function PrzyciskOceny({ id, nazwa, opis, ocena: zBazy }: { id: string; nazwa: string; opis: string; ocena: SkrotOceny | null }) {
  const [otwarte, setOtwarte] = useState(false);
  // Świeżo zapisaną ocenę pokazujemy od razu, zanim odświeży się cały ekran
  const [zapisana, setZapisana] = useState<SkrotOceny | null>(null);
  useEffect(() => setZapisana(null), [zBazy]);
  const ocena = zapisana ?? zBazy;
  const skrot = ocena ? [ocena.feel ? `samopoczucie ${ocena.feel}` : "", ocena.fatigue ? `zmęczenie ${ocena.fatigue}` : ""].filter(Boolean).join(" · ") : "";
  return (
    <>
      <button
        type="button"
        onClick={() => setOtwarte(true)}
        aria-label={`${ocena ? "Zmień ocenę" : "Dodaj komentarz"}: ${nazwa}`}
        className={`flex min-h-9 w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-[13px] transition ${ocena ? "bg-tlo hover:bg-wybrany" : "border border-dashed border-ramka font-semibold text-glowny hover:bg-tlo"}`}
      >
        <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full text-base leading-none font-bold ${ocena ? "bg-ok-tlo text-ok" : "bg-akcent text-ciemny"}`}>
          {ocena ? "✓" : "+"}
        </span>
        {ocena ? (
          <span className="flex min-w-0 flex-1 flex-col">
            {skrot && <span className="font-semibold first-letter:uppercase">{skrot}</span>}
            {ocena.comment && <span className="line-clamp-2 text-szary">„{ocena.comment}”</span>}
          </span>
        ) : (
          "Dodaj komentarz"
        )}
        {ocena && <span className="shrink-0 text-xs text-glowny">zmień</span>}
      </button>
      {otwarte && <OknoOceny id={id} nazwa={nazwa} opis={opis} ocena={ocena} poTreningu={false} zamknij={() => setOtwarte(false)} poZapisie={setZapisana} />}
    </>
  );
}

/** Okienko po mocnym treningu. „Później” chowa je do następnego uruchomienia aplikacji. */
export function OkienkoPoTreningu({ id, nazwa, opis }: { id: string; nazwa: string; opis: string }) {
  const klucz = `pos-ocena-${id}`;
  const [widoczne, setWidoczne] = useState(false);
  useEffect(() => {
    try {
      setWidoczne(!sessionStorage.getItem(klucz));
    } catch {
      setWidoczne(true);
    }
  }, [klucz]);
  if (!widoczne) return null;
  const zamknij = () => {
    try {
      sessionStorage.setItem(klucz, "1");
    } catch {}
    setWidoczne(false);
  };
  return <OknoOceny id={id} nazwa={nazwa} opis={opis} ocena={null} poTreningu zamknij={zamknij} />;
}
