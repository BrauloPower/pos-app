"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { kontekstPrzypisania, przypiszProgram, zmienTerminy, type KontekstZawodnika } from "@/app/silownia/actions";
import { Komunikat } from "@/components/Komunikat";
import { dataPL, dodajDni, krotkiDzien, poniedzialek } from "@/lib/daty";
import { liczbaPL } from "@/lib/format-sport";
import { czytajLiczbe, dataSesji, domyslneDni, koniecCyklu, type Program } from "@/lib/silownia/programy";
import type { Osoba } from "./Maksima";
import { Okno } from "./Okno";

type Wynik = { ok?: string; blad?: string };
export type Grupa = { id: string; nazwa: string; czlonkowie: string[] };
export type Trwajacy = { id: string; athlete_id: string; name: string; start_date: string; cycle_weeks: number };

const DNI = ["pon.", "wt.", "śr.", "czw.", "pt.", "sob.", "niedz."];
type Termin = { id: string; label: string; weekday: number; minuty: string; tss: string };

/** Przypisanie programu zawodnikom albo zmiana dni, czasu i TSS w trwającym programie. */
export function Przypisz({ program: p, zawodnicy, grupy, trwajace, dzis, zamknij, gotowe }: { program: Program; zawodnicy: Osoba[]; grupy: Grupa[]; trwajace: Trwajacy[]; dzis: string; zamknij: () => void; gotowe: (w: Wynik) => void }) {
  const trwa = p.status === "aktywny";
  const dlaJednego = p.athlete_id !== null;
  const [wybrani, setWybrani] = useState<string[]>(p.athlete_id ? [p.athlete_id] : []);
  const [start, setStart] = useState(p.start_date ?? dodajDni(poniedzialek(dzis), 7));
  const [terminy, setTerminy] = useState<Termin[]>(() => {
    const dni = domyslneDni(p.sesje.length);
    return p.sesje.map((s, i) => ({ id: s.id!, label: s.label, weekday: s.weekday ?? dni[i], minuty: s.minutes?.toString() ?? "", tss: s.tss?.toString() ?? "" }));
  });
  const [zakoncz, setZakoncz] = useState(true);
  const [kontekst, setKontekst] = useState<KontekstZawodnika[]>([]);
  const [blad, setBlad] = useState("");
  const [zapisuje, zapisz] = useTransition();
  const dobraData = /^\d{4}-\d{2}-\d{2}$/.test(start);
  const koniec = dobraData ? koniecCyklu(start, p.cycle_weeks) : "";
  const klucz = [...wybrani].sort().join(",");

  // Zaplanowany TSS i zawody wybranych osób – żeby dobrać dni sesji
  useEffect(() => {
    if (!klucz || !dobraData) return setKontekst([]);
    let aktualne = true;
    kontekstPrzypisania(klucz.split(","), start, p.cycle_weeks)
      .then((k) => aktualne && setKontekst(k))
      .catch(() => aktualne && setKontekst([]));
    return () => {
      aktualne = false;
    };
  }, [klucz, start, dobraData, p.cycle_weeks]);

  const nachodzace = useMemo(
    () => (dobraData ? trwajace.filter((t) => t.id !== p.id && wybrani.includes(t.athlete_id) && koniecCyklu(t.start_date, t.cycle_weeks) >= start) : []),
    [trwajace, wybrani, start, dobraData, p.id]
  );
  const przelacz = (ids: string[], tak: boolean) => setWybrani((w) => (tak ? [...new Set([...w, ...ids])] : w.filter((x) => !ids.includes(x))));
  const ustaw = (id: string, z: Partial<Termin>) => setTerminy((l) => l.map((t) => (t.id === id ? { ...t, ...z } : t)));
  const nazwa = (id: string) => zawodnicy.find((z) => z.id === id)?.nazwa ?? "Zawodnik";
  const pierwszyTydzien = dobraData ? Array.from({ length: 7 }, (_, i) => dodajDni(start, i)) : [];
  const sesjeDnia = (d: string) => terminy.filter((t) => dataSesji(start, 1, t.weekday) === d).map((t) => t.label);

  const wyslij = () => {
    const lista = terminy.map((t) => ({ id: t.id, weekday: t.weekday, minutes: czytajLiczbe(t.minuty, 5, 600), tss: czytajLiczbe(t.tss, 0, 1000) }));
    if (lista.some((t) => t.minutes === undefined || t.tss === undefined)) return setBlad("Czas to od 5 do 600 minut, a TSS od 0 do 1000.");
    const dobre = lista as { id: string; weekday: number; minutes: number | null; tss: number | null }[];
    setBlad("");
    zapisz(async () => {
      try {
        const w = trwa ? await zmienTerminy(p.id!, dobre) : await przypiszProgram({ program_id: p.id!, zawodnicy: wybrani, start, terminy: dobre, zakonczPoprzednie: zakoncz && nachodzace.length > 0 });
        if (w.blad) setBlad(w.blad);
        else gotowe(w);
      } catch {
        setBlad("Brak połączenia. Sprawdź w kalendarzu, czy sesje się zapisały, i spróbuj ponownie.");
      }
    });
  };

  return (
    <Okno tytul={trwa ? "Terminy sesji" : "Przypisz program"} zamknij={zamknij} szerokosc="max-w-3xl">
      {!dlaJednego && (
        <fieldset className="m-0 flex flex-col gap-2 rounded-md border border-ramka px-3 py-2.5">
          <legend className="px-1 text-[12px] font-bold">Dla kogo</legend>
          {grupy.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {grupy.map((g) => {
                const wszyscy = g.czlonkowie.every((x) => wybrani.includes(x));
                return (
                  <button key={g.id} type="button" aria-pressed={wszyscy} className={`min-h-8 rounded-full border border-ramka px-3 text-[13px] font-semibold ${wszyscy ? "bg-wybrany text-white" : "text-glowny"}`} onClick={() => przelacz(g.czlonkowie, !wszyscy)}>
                    grupa {g.nazwa} ({g.czlonkowie.length})
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
            {zawodnicy.map((z) => (
              <label key={z.id} className="flex items-center gap-1.5">
                <input type="checkbox" className="size-4 accent-akcent" checked={wybrani.includes(z.id)} onChange={(e) => przelacz([z.id], e.target.checked)} />
                {z.nazwa}
              </label>
            ))}
            {zawodnicy.length === 0 && <span className="text-szary">Nie masz jeszcze przypisanych zawodników.</span>}
          </div>
          {wybrani.length > 1 && <span className="text-[12px] text-szary">Każda osoba dostanie własną kopię programu, którą można potem zmienić osobno.</span>}
        </fieldset>
      )}

      {!trwa && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-bold">Start cyklu</span>
          <input type="date" className="pole w-auto" value={start} max={dodajDni(dzis, 365)} onChange={(e) => setStart(e.target.value)} />
          {dobraData && (
            <span className="text-szary">
              {p.cycle_weeks} tyg., do {dataPL(koniec, { day: "numeric", month: "long", year: "numeric" })}
              {start < dzis ? " · sesje sprzed dziś nie trafią do kalendarza" : ""}
            </span>
          )}
        </label>
      )}

      <div className="flex flex-col gap-1.5" role="group" aria-label="Dni sesji">
        <div className="grid grid-cols-[minmax(0,1fr)_7rem_4.5rem_4.5rem] gap-2 text-[12px] text-szary" aria-hidden>
          <span>Sesja</span>
          <span>Dzień</span>
          <span>Czas (min)</span>
          <span>TSS</span>
        </div>
        {terminy.map((t) => (
          <div key={t.id} className="grid grid-cols-[minmax(0,1fr)_7rem_4.5rem_4.5rem] items-center gap-2">
            <b className="truncate">{t.label}</b>
            <select className="pole px-2 py-1.5" value={t.weekday} aria-label={`Dzień: ${t.label}`} onChange={(e) => ustaw(t.id, { weekday: Number(e.target.value) })}>
              {DNI.map((d, i) => (
                <option key={d} value={i + 1}>
                  {d}
                </option>
              ))}
            </select>
            <input className="pole px-2 py-1.5" inputMode="numeric" value={t.minuty} aria-label={`Czas: ${t.label}`} onChange={(e) => ustaw(t.id, { minuty: e.target.value })} />
            <input className="pole px-2 py-1.5" inputMode="numeric" value={t.tss} aria-label={`TSS: ${t.label}`} onChange={(e) => ustaw(t.id, { tss: e.target.value })} />
          </div>
        ))}
      </div>

      {kontekst.length > 0 && (
        <div className="flex flex-col gap-2 rounded-md border border-ramka px-3 py-2.5">
          <span className="text-[12px] font-bold">{trwa ? "Pierwszy tydzień cyklu" : "Pierwszy tydzień"}: zaplanowany TSS i sesje siłowe</span>
          <div className="relative overflow-x-auto">
            <table className="w-full border-collapse text-center text-[13px]">
              <thead>
                <tr className="text-[12px] text-szary">
                  <th className="py-1 text-left font-medium">Zawodnik</th>
                  {pierwszyTydzien.map((d) => (
                    <th key={d} className="px-1.5 py-1 font-medium whitespace-nowrap">
                      {krotkiDzien(d)} {dataPL(d, { day: "numeric" })}
                      {sesjeDnia(d).length > 0 && <span className="block font-bold text-glowny">{sesjeDnia(d).join(", ")}</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {kontekst.map((k) => (
                  <tr key={k.id} className="border-t border-linia">
                    <td className="py-1 pr-2 text-left font-semibold">{nazwa(k.id)}</td>
                    {pierwszyTydzien.map((d) => (
                      <td key={d} className="px-1.5 py-1 font-mono">
                        {k.tss[d] ? liczbaPL(k.tss[d]) : "–"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {kontekst.some((k) => k.zawody.length > 0) && (
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
              {kontekst.flatMap((k) =>
                k.zawody.map((z) => (
                  <li key={k.id + z.name + z.day}>
                    <b className="text-ostrzezenie">{dataPL(z.day)}</b> {z.name}
                    {z.priority ? ` (${z.priority})` : ""} · {nazwa(k.id)}
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      )}

      {nachodzace.length > 0 && (
        <label className="flex items-start gap-2 rounded-md bg-ostrzezenie-tlo px-3 py-2.5 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-akcent" checked={zakoncz} onChange={(e) => setZakoncz(e.target.checked)} />
          <span>
            <b>Zakończ poprzedni program.</b> Jeszcze trwa: {nachodzace.map((t) => `${nazwa(t.athlete_id)} – ${t.name} (do ${dataPL(koniecCyklu(t.start_date, t.cycle_weeks))})`).join("; ")}. Jego niewykonane sesje od dnia startu nowego cyklu znikną z kalendarza.
          </span>
        </label>
      )}
      {trwa && <p className="m-0 text-[13px] text-szary">Zmiana obejmuje tylko przyszłe sesje. Sesje usunięte wcześniej z kalendarza wrócą na swoje miejsce.</p>}
      {blad && <Komunikat rodzaj="blad">{blad}</Komunikat>}
      <button type="button" className="przycisk self-start" disabled={zapisuje || !wybrani.length || !dobraData || !terminy.length} onClick={wyslij}>
        {zapisuje ? "Zapisuję…" : trwa ? "Zapisz terminy" : wybrani.length > 1 ? `Przypisz (${wybrani.length})` : "Przypisz"}
      </button>
    </Okno>
  );
}
