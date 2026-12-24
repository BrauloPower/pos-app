"use client";

import { useState, useTransition } from "react";
import { czasNaTekst, EdytorSchodkow, tekstNaCzas } from "./EdytorSchodkow";
import Link from "next/link";
import { ListaCwiczen } from "./ListaCwiczen";
import { TabelaCwiczen } from "./TabelaCwiczen";
import { Komunikat } from "@/components/Komunikat";
import { parsujCwiczenia, type Cwiczenie } from "@/lib/plan/cwiczenia";
import { progiDla, type ProgiSportow } from "@/lib/plan/progi";
import { oszacujZTempa, parsujKroki, podsumuj, reczneZBazy, rozwin, SPORTY, SPORTY_Z_KROKAMI, tekstIntervals, type Element, type Reczne } from "@/lib/plan/kroki";
import { czas, liczbaPL } from "@/lib/format-sport";

export interface TreningWEdytorze {
  id?: string | null;
  name: string;
  sport: string;
  description: string | null;
  steps: unknown;
  exercises?: unknown;
  duration_secs?: number | null;
  tss_est?: number | null;
  day?: string;
  category_id?: string | null;
  subtype_id?: string | null;
  library_id?: string | null;
  /** adres programu siłowego, z którego pochodzi sesja – ćwiczenia zmienia się tam */
  program?: string | null;
}

export type Kategoria = { id: string; name: string; parent_id: string | null };
export type TreningDoZapisu = TreningWEdytorze & { steps: Element[]; exercises: Cwiczenie[]; reczne: Reczne | null };
/** Sporty z listą ćwiczeń zamiast kroków. */
const Z_CWICZENIAMI = new Set(["WeightTraining", "Yoga"]);
type Wynik = { ok?: string; blad?: string; id?: string };

export function EdytorTreningu({
  poczatek,
  tytul,
  dni,
  kategorie,
  progi,
  zapisz,
  zapiszWBibliotece,
  zamknij,
  sporty,
  dodatkowo,
}: {
  poczatek: TreningWEdytorze;
  tytul: string;
  dni?: { dzien: string; etykieta: string }[];
  kategorie?: Kategoria[];
  progi?: ProgiSportow;
  zapisz: (t: TreningDoZapisu) => Promise<Wynik>;
  zapiszWBibliotece?: (t: TreningDoZapisu) => Promise<Wynik>;
  zamknij: () => void;
  sporty?: string[]; // trening motoryczny: tylko te sporty i same ćwiczenia, bez kroków
  dodatkowo?: React.ReactNode;
}) {
  const [t, setT] = useState<TreningWEdytorze>(poczatek);
  const [kroki, setKroki] = useState<Element[]>(() => parsujKroki(poczatek.steps));
  const [cwiczenia, setCwiczenia] = useState<Cwiczenie[]>(() => parsujCwiczenia(poczatek.exercises));
  const [reczne, setReczne] = useState<Reczne | null>(() => reczneZBazy(poczatek.steps, poczatek.duration_secs, poczatek.tss_est));
  const [pokazKroki, setPokazKroki] = useState(false);
  const [tekst, setTekst] = useState(false);
  const [stan, setStan] = useState<Wynik>({});
  const [trwa, start] = useTransition();
  const sum = podsumuj(kroki);
  const progiSportu = progi ? progiDla(progi, t.sport) : undefined;
  const zTempa = reczne === null ? oszacujZTempa(kroki, progiSportu?.tempo) : null;
  // Bez kroków czas i TSS zawsze wpisuje trener; z krokami może nadpisać wyliczenie.
  const bezKrokow = kroki.length === 0;
  const recznie = bezKrokow || reczne !== null;
  const edytorKrokow = SPORTY_Z_KROKAMI.has(t.sport) || !bezKrokow || pokazKroki;
  const sekundy = (recznie ? reczne?.sekundy : null) ?? sum.sekundy;
  const tss = (recznie ? reczne?.tss : null) ?? sum.tss;
  const IF = sekundy ? Math.sqrt(tss / ((sekundy / 3600) * 100)) : 0;
  const glowne = (kategorie ?? []).filter((k) => !k.parent_id);
  const podtypy = (kategorie ?? []).filter((k) => k.parent_id && k.parent_id === t.category_id);
  const rower = t.sport === "Ride" || t.sport === "VirtualRide";
  const bezMocy = rower && rozwin(kroki).some((k) => k.cel && k.cel.rodzaj !== "power");
  const zakresy = rower && rozwin(kroki).some((k) => k.cel && !k.rampa && k.cel.od !== k.cel.do);

  const wykonaj = (f: (x: TreningDoZapisu) => Promise<Wynik>, zamykaj: boolean) =>
    start(async () => {
      const w = await f({ ...t, steps: kroki, exercises: parsujCwiczenia(cwiczenia), reczne });
      setStan(w);
      if (w.ok && zamykaj) zamknij();
    });

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-base font-extrabold">{tytul}</h2>
        <button type="button" onClick={zamknij} className="przycisk-jasny px-2.5" aria-label="Zamknij">
          ×
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_1.2fr_1.2fr]">
        <label className="col-span-2 flex flex-col gap-0.5 sm:col-span-1">
          <span className="etykieta">Nazwa</span>
          <input className="pole" value={t.name} maxLength={120} onChange={(e) => setT({ ...t, name: e.target.value })} autoFocus={!t.id} />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="etykieta">Sport</span>
          <select className="pole" value={t.sport} disabled={!!t.program} onChange={(e) => setT({ ...t, sport: e.target.value })}>
            {SPORTY.filter((s) => !sporty || sporty.includes(s.kod) || s.kod === poczatek.sport).map((s) => (
              <option key={s.kod} value={s.kod}>
                {s.nazwa}
              </option>
            ))}
          </select>
        </label>
        {dni ? (
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Dzień</span>
            <select className="pole" value={t.day} onChange={(e) => setT({ ...t, day: e.target.value })}>
              {dni.map((d) => (
                <option key={d.dzien} value={d.dzien}>
                  {d.etykieta}
                </option>
              ))}
            </select>
          </label>
        ) : kategorie ? (
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Kategoria</span>
            <select className="pole" value={t.category_id ?? ""} onChange={(e) => setT({ ...t, category_id: e.target.value || null, subtype_id: null })}>
              <option value="">—</option>
              {glowne.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {!dni && podtypy.length > 0 && (
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Podtyp</span>
            <select className="pole" value={t.subtype_id ?? ""} onChange={(e) => setT({ ...t, subtype_id: e.target.value || null })}>
              <option value="">—</option>
              {podtypy.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <CzasITss
        recznie={recznie}
        bezKrokow={bezKrokow}
        wartosci={{ sekundy: recznie ? (reczne?.sekundy ?? (sum.sekundy || null)) : sum.sekundy || null, tss: recznie ? (reczne?.tss ?? (sum.tss || null)) : sum.tss || null }}
        zmien={setReczne}
      />

      <div className="flex flex-wrap gap-x-4 gap-y-0.5 rounded-md bg-tlo px-2.5 py-1.5 font-mono text-[12px]">
        <span>
          czas <b>{sekundy ? czas(sekundy) : "—"}</b>
        </span>
        {sum.metry > 0 && (
          <span>
            dystans <b>{liczbaPL(sum.metry)} m</b>
          </span>
        )}
        <span>
          TSS <b>{tss || "—"}</b>
        </span>
        <span>
          IF <b>{IF ? liczbaPL(IF, 2) : "—"}</b>
        </span>
        {!sporty && (
          <button type="button" className="ml-auto font-sans text-[11px] font-bold text-glowny" onClick={() => setTekst(!tekst)}>
            {tekst ? "ukryj tekst intervals.icu" : "tekst intervals.icu"}
          </button>
        )}
      </div>
      {tekst && <pre className="m-0 overflow-auto rounded-md bg-black/30 p-2.5 font-kod text-[11px] text-white">{tekstIntervals(kroki, t.sport) || "—"}</pre>}

      {zTempa && (
        <p className="m-0 flex flex-wrap items-center gap-2 rounded-md bg-blekit/60 px-2.5 py-1.5 text-[12px]">
          Z krokami na dystans wychodzi ok. {czas(zTempa.sekundy)} i {zTempa.tss} TSS (z tempa progowego).
          <button type="button" className="font-bold text-glowny" onClick={() => setReczne(zTempa)}>
            Wstaw do planu
          </button>
        </p>
      )}

      {edytorKrokow ? (
        <EdytorSchodkow kroki={kroki} zmien={setKroki} sport={t.sport} progi={progiSportu} />
      ) : sporty ? null : (
        <button type="button" className="self-start text-[12px] font-bold text-glowny" onClick={() => setPokazKroki(true)}>
          + dodaj kroki treningu
        </button>
      )}

      {t.program ? (
        <div className="flex flex-col gap-1 rounded-md border border-ramka px-3 py-2">
          <span className="text-[12px] text-szary">
            Ćwiczenia pochodzą z programu siłowego.{" "}
            <Link href={t.program} className="font-bold">
              Zmień w programie
            </Link>
          </span>
          <ListaCwiczen lista={cwiczenia} />
        </div>
      ) : (sporty || Z_CWICZENIAMI.has(t.sport) || cwiczenia.length > 0) && (
        <TabelaCwiczen lista={cwiczenia} zmien={setCwiczenia} nazwaZPliku={(n) => setT((x) => (x.name.trim() ? x : { ...x, name: n.slice(0, 120) }))} />
      )}

      {rower && (bezMocy || zakresy) && (
        <p className="m-0 rounded-md bg-ostrzezenie-tlo px-2.5 py-1.5 text-[12px] text-ostrzezenie">
          {bezMocy
            ? "Tryb ERG na trenażerze działa tylko z celem mocy (% FTP) – kroki z tętnem/tempem trenażer pominie."
            : "W ERG trenażer trzyma środek zakresu. Dla dokładnej mocy ustaw „wartość (ERG)”."}
        </p>
      )}

      <label className="flex flex-col gap-0.5">
        <span className="etykieta">Opis dla zawodnika</span>
        <textarea
          className="pole min-h-14"
          value={t.description ?? ""}
          maxLength={4000}
          onChange={(e) => setT({ ...t, description: e.target.value })}
          placeholder="Cel treningu, wskazówki…"
        />
      </label>

      {dodatkowo}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="przycisk" disabled={trwa} onClick={() => wykonaj(zapisz, true)}>
          {trwa ? "Zapisuję…" : "Zapisz"}
        </button>
        {zapiszWBibliotece && (
          <button type="button" className="przycisk-jasny" disabled={trwa} onClick={() => wykonaj(zapiszWBibliotece, false)}>
            Zapisz w bibliotece
          </button>
        )}
        {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
        {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
      </div>
    </div>
  );
}

/** Czas i TSS: wyliczone z kroków albo wpisane przez trenera (siłownia i inne formy – zawsze ręcznie). */
function CzasITss({
  recznie,
  bezKrokow,
  wartosci,
  zmien,
}: {
  recznie: boolean;
  bezKrokow: boolean;
  wartosci: Reczne;
  zmien: (r: Reczne | null) => void;
}) {
  return (
    <fieldset className="m-0 flex flex-wrap items-end gap-2 rounded-md border border-ramka px-2.5 py-2">
      <legend className="px-1 text-[12px] font-bold">Planowany czas i TSS</legend>
      {!bezKrokow && (
        <div className="flex gap-0.5 rounded-md bg-tlo p-0.5 text-[12px] font-bold" role="group" aria-label="Skąd czas i TSS">
          <button type="button" aria-pressed={!recznie} className={`rounded px-2 py-1 ${recznie ? "" : "bg-wybrany text-white"}`} onClick={() => zmien(null)}>
            Z kroków
          </button>
          <button type="button" aria-pressed={recznie} className={`rounded px-2 py-1 ${recznie ? "bg-wybrany text-white" : ""}`} onClick={() => !recznie && zmien(wartosci)}>
            Ręcznie
          </button>
        </div>
      )}
      <label className="flex flex-col gap-0.5">
        <span className="etykieta">Czas (min lub g:mm:ss)</span>
        <input
          key={`c${recznie}${wartosci.sekundy}`}
          className="pole w-32 py-1.5"
          defaultValue={czasNaTekst(wartosci.sekundy)}
          disabled={!recznie}
          placeholder="np. 60"
          onBlur={(e) => {
            const t = e.target.value.trim();
            const s = tekstNaCzas(t);
            if (t && (!s || s > 24 * 3600)) e.target.value = czasNaTekst(wartosci.sekundy);
            else if (s !== wartosci.sekundy) zmien({ ...wartosci, sekundy: t ? s : null });
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
      </label>
      <label className="flex flex-col gap-0.5">
        <span className="etykieta">TSS</span>
        <input
          className="pole w-20 py-1.5"
          inputMode="numeric"
          value={wartosci.tss ?? ""}
          disabled={!recznie}
          placeholder="np. 40"
          onChange={(e) => {
            const t = e.target.value.replace(/\D/g, "").slice(0, 4);
            zmien({ ...wartosci, tss: t ? Math.min(2000, Number(t)) : null });
          }}
        />
      </label>
      <span className="basis-full text-[11px] text-szary">
        {bezKrokow ? "Wpisz czas i TSS – liczą się do sumy tygodnia i prognozy CTL." : recznie ? "Wpisane wartości zastępują wyliczenie z kroków." : "Wyliczone z kroków. Wybierz „Ręcznie”, aby wpisać własne."}
      </span>
    </fieldset>
  );
}
