"use client";

import { useState, useTransition } from "react";
import { usunMaksimum, zapiszMaksimum } from "@/app/silownia/actions";
import { Komunikat } from "@/components/Komunikat";
import { dataPL } from "@/lib/daty";
import { pelnaNazwa } from "@/lib/silownia/cwiczenia";
import { aktualneMaksima, czytajLiczbe, liczba, szacujMaks, type Maksimum } from "@/lib/silownia/programy";
import { Okno } from "./Okno";
import { WyborCwiczenia, type CwiczenieNaLiscie } from "./WyborCwiczenia";

type Wynik = { ok?: string; blad?: string };
export type Osoba = { id: string; nazwa: string };

const zrodlo = (m: Maksimum) => (m.from_reps ? `z serii ${liczba(m.from_load!)} kg × ${m.from_reps}` : "wpisane");

/** Wpisanie maksimum wprost albo oszacowanie z serii, np. 100 kg × 5. */
export function OknoMaksimum({ zawodnik, cwiczenie, biezace, zamknij, gotowe }: { zawodnik: Osoba; cwiczenie: { id: string; name: string; name_pl?: string | null }; biezace?: Maksimum; zamknij: () => void; gotowe: (w: Wynik) => void }) {
  const [zSerii, setZSerii] = useState(false);
  const [kg, setKg] = useState("");
  const [powt, setPowt] = useState("5");
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  const n = czytajLiczbe(kg, 0.5, 1000);
  const r = Number(powt);
  const szacunek = zSerii && n && r >= 1 && r <= 12 ? szacujMaks(n, r) : null;
  return (
    <Okno tytul={`Maksimum: ${cwiczenie.name}`} zamknij={zamknij} szerokosc="max-w-md">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!n) return setBlad("Wpisz ciężar w kilogramach, np. 62,5.");
          start(async () => {
            try {
              const w = await zapiszMaksimum({ athlete_id: zawodnik.id, exercise_id: cwiczenie.id, kg: n, powt: zSerii ? r : null });
              if (w.blad) setBlad(w.blad);
              else gotowe(w);
            } catch {
              setBlad("Brak połączenia. Spróbuj ponownie.");
            }
          });
        }}
      >
        <p className="m-0 text-sm text-szary">
          {zawodnik.nazwa}
          {cwiczenie.name_pl ? ` · ${cwiczenie.name_pl}` : ""}
          {biezace ? ` · teraz ${liczba(biezace.max_kg)} kg (${dataPL(biezace.day)})` : " · brak maksimum"}
        </p>
        <div role="group" aria-label="Sposób podania" className="flex self-start rounded-full border border-ramka bg-tlo p-0.5">
          {([false, true] as const).map((v) => (
            <button key={String(v)} type="button" aria-pressed={zSerii === v} onClick={() => setZSerii(v)} className={`min-h-8 rounded-full px-3 text-[13px] font-semibold ${zSerii === v ? "bg-wybrany text-white" : "text-szary"}`}>
              {v ? "Oszacuj z serii" : "Znam maksimum"}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <label className="flex flex-1 flex-col gap-1 text-[13px] text-szary">
            {zSerii ? "Ciężar w serii (kg)" : "Maksimum (kg)"}
            <input className="pole" inputMode="decimal" autoFocus value={kg} onChange={(e) => setKg(e.target.value)} placeholder={zSerii ? "100" : "120"} />
          </label>
          {zSerii && (
            <label className="flex w-32 flex-col gap-1 text-[13px] text-szary">
              Powtórzenia
              <select className="pole" value={powt} onChange={(e) => setPowt(e.target.value)}>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        {zSerii && <p className="m-0 text-sm">{szacunek ? <>Szacowane maksimum: <b>{liczba(szacunek)} kg</b></> : <span className="text-szary">Najdokładniej wychodzi z serii do 5 powtórzeń.</span>}</p>}
        {blad && <Komunikat rodzaj="blad">{blad}</Komunikat>}
        <button type="submit" className="przycisk self-start" disabled={trwa}>
          {trwa ? "Zapisuję…" : "Zapisz"}
        </button>
      </form>
    </Okno>
  );
}

export function Maksima({ zawodnicy, maksima, cwiczenia: poczatek, wybrany }: { zawodnicy: Osoba[]; maksima: Maksimum[]; cwiczenia: CwiczenieNaLiscie[]; wybrany?: string }) {
  const [zawodnik, setZawodnik] = useState(zawodnicy.find((z) => z.id === wybrany)?.id ?? zawodnicy[0]?.id ?? "");
  const [cwiczenia, setCwiczenia] = useState(poczatek);
  const [edycja, setEdycja] = useState<string | null>(null);
  const [stan, setStan] = useState<Wynik>({});
  const [trwa, start] = useTransition();
  const osoba = zawodnicy.find((z) => z.id === zawodnik);
  if (!osoba) return <p className="karta m-0 text-sm text-szary">Nie masz jeszcze przypisanych zawodników.</p>;
  const jego = maksima.filter((m) => m.athlete_id === zawodnik);
  const aktualne = aktualneMaksima(jego);
  const wiersze = [...aktualne.values()].map((m) => ({ m, c: cwiczenia.find((c) => c.id === m.exercise_id) })).sort((a, b) => (a.c?.name ?? "").localeCompare(b.c?.name ?? ""));
  const wEdycji = cwiczenia.find((c) => c.id === edycja);
  return (
    <section className="karta flex flex-col gap-3" aria-label="Maksima zawodników">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="naglowek mr-auto">Maksima</h2>
        <select className="pole w-auto font-bold" value={zawodnik} onChange={(e) => (setZawodnik(e.target.value), setStan({}))} aria-label="Zawodnik">
          {zawodnicy.map((z) => (
            <option key={z.id} value={z.id}>
              {z.nazwa}
            </option>
          ))}
        </select>
      </div>
      <p className="m-0 text-sm text-szary">Z maksimum aplikacja liczy kilogramy w programach zapisanych w procentach. Zmiana przelicza tylko przyszłe sesje.</p>
      {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
      {wiersze.length === 0 && <p className="m-0 text-sm text-szary">Ta osoba nie ma jeszcze wpisanych maksimów.</p>}
      <ul className="m-0 flex list-none flex-col p-0">
        {wiersze.map(({ m, c }) => {
          const poprzednie = jego.filter((x) => x.exercise_id === m.exercise_id && x.id !== m.id).slice(0, 3);
          return (
            <li key={m.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-linia py-2 first:border-t-0">
              <span className="min-w-48 flex-1 font-semibold">{c ? pelnaNazwa(c) : "Ćwiczenie"}</span>
              <span className="font-mono text-[17px] font-bold">{liczba(m.max_kg)} kg</span>
              <span className="min-w-56 text-[13px] text-szary">
                {dataPL(m.day, { day: "numeric", month: "short", year: "numeric" })}, {zrodlo(m)}
                {poprzednie.length > 0 && ` · wcześniej ${poprzednie.map((x) => `${liczba(x.max_kg)}`).join(", ")} kg`}
              </span>
              <span className="flex gap-3 text-[13px] font-bold">
                <button type="button" className="text-glowny" onClick={() => setEdycja(m.exercise_id)}>
                  Nowe maksimum
                </button>
                <button type="button" className="text-ostrzezenie" disabled={trwa} onClick={() => confirm(`Usunąć maksimum ${liczba(m.max_kg)} kg?`) && start(async () => setStan(await usunMaksimum(m.id)))}>
                  Usuń
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      <WyborCwiczenia cwiczenia={cwiczenia} wybierz={setEdycja} dodano={(c) => setCwiczenia((l) => [...l, c])} podpowiedz="Wpisz maksimum – znajdź ćwiczenie…" />
      {edycja && wEdycji && (
        <OknoMaksimum
          zawodnik={osoba}
          cwiczenie={wEdycji}
          biezace={aktualne.get(edycja)}
          zamknij={() => setEdycja(null)}
          gotowe={(w) => {
            setStan(w);
            setEdycja(null);
          }}
        />
      )}
    </section>
  );
}
