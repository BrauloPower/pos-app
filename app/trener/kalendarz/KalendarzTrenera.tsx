"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { EdytorTreningu, type Kategoria, type TreningWEdytorze } from "@/components/plan/EdytorTreningu";
import { czas, liczbaPL, procent } from "@/lib/format-sport";
import { roznicaDni } from "@/lib/daty";
import { SPORTY } from "@/lib/plan/kroki";
import { usunTreningi, wklej, wyslijTydzien, zapiszTrening, zapiszWBibliotece } from "./actions";

export interface ElementPlanu {
  id: string;
  day: string;
  sport: string;
  name: string;
  description: string | null;
  steps: unknown;
  duration_secs: number | null;
  tss_est: number | null;
  wysylka: "niewysłany" | "wysłany" | "zmieniony";
  wykonanie: { id: string; realizacja: number | null; tss: number | null } | "pominięty" | null;
}

export interface InnyWpis {
  id: string;
  day: string;
  rodzaj: "intervals" | "poza-planem";
  name: string;
  sport: string;
  czas: number | null;
  tss: number | null;
  realizacja: number | null;
  aktywnosc?: string;
}

interface PozycjaBiblioteki {
  id: string;
  name: string;
  sport: string;
  category_id: string | null;
  subtype_id: string | null;
  description: string | null;
  steps: unknown;
  duration_secs: number | null;
  tss_est: number | null;
}

type Schowek = { tryb: "kopiuj" | "wytnij"; elementy: { id: string; przesuniecie: number }[]; opis: string };
const KLUCZ = "pos-schowek-planu";
const SPORT = Object.fromEntries(SPORTY.map((s) => [s.kod, s.nazwa])) as Record<string, string>;

function czytajSchowek(): Schowek | null {
  try {
    const s = localStorage.getItem(KLUCZ);
    return s ? (JSON.parse(s) as Schowek) : null;
  } catch {
    return null;
  }
}

export function KalendarzTrenera({
  zawodnik,
  pon,
  dzis,
  dni,
  elementy,
  inne,
  biblioteka,
  kategorie,
  progi,
}: {
  zawodnik: { id: string; nazwa: string; polaczony: boolean };
  pon: string;
  dzis: string;
  dni: { dzien: string; etykieta: string }[];
  elementy: ElementPlanu[];
  inne: InnyWpis[];
  biblioteka: PozycjaBiblioteki[];
  kategorie: Kategoria[];
  progi: { ftp: number | null; lthr: number | null };
}) {
  const [schowek, setSchowek] = useState<Schowek | null>(null);
  const [panel, setPanel] = useState<{ rodzaj: "edytor"; t: TreningWEdytorze } | { rodzaj: "biblioteka"; dzien: string } | null>(null);
  const [stan, setStan] = useState<{ ok?: string; blad?: string }>({});
  const [trwa, start] = useTransition();
  const [szukaj, setSzukaj] = useState("");
  const [kat, setKat] = useState("");

  useEffect(() => {
    setSchowek(czytajSchowek());
    const f = () => setSchowek(czytajSchowek());
    window.addEventListener("storage", f);
    return () => window.removeEventListener("storage", f);
  }, []);

  const ustawSchowek = (s: Schowek | null) => {
    try {
      if (s) localStorage.setItem(KLUCZ, JSON.stringify(s));
      else localStorage.removeItem(KLUCZ);
    } catch {}
    setSchowek(s);
    if (s) setStan({ ok: `${s.tryb === "kopiuj" ? "Skopiowano" : "Wycięto"}: ${s.opis}. Wybierz „Wklej” w dniu docelowym (także u innego zawodnika).` });
  };

  const doSchowka = (tryb: Schowek["tryb"], lista: ElementPlanu[], opis: string) => {
    if (!lista.length) return setStan({ blad: "Brak treningów z aplikacji do skopiowania." });
    const pierwszy = lista.map((e) => e.day).sort()[0];
    ustawSchowek({ tryb, opis, elementy: lista.map((e) => ({ id: e.id, przesuniecie: roznicaDni(pierwszy, e.day) })) });
  };

  const akcja = (f: () => Promise<{ ok?: string; blad?: string }>) =>
    start(async () => {
      setStan(await f());
    });

  const wklejTu = (dzien: string) =>
    schowek &&
    akcja(async () => {
      const w = await wklej({ tryb: schowek.tryb, elementy: schowek.elementy, athlete_id: zawodnik.id, dzien });
      if (w.ok && schowek.tryb === "wytnij") ustawSchowek(null);
      return w;
    });

  const doWyslania = elementy.filter((e) => e.wysylka !== "wysłany").length;
  const nowy = (dzien: string): TreningWEdytorze => ({ name: "", sport: "Ride", description: "", steps: [], day: dzien });

  const zBiblioteki = useMemo(() => {
    const q = szukaj.trim().toLowerCase();
    return biblioteka.filter((b) => (!kat || b.category_id === kat || b.subtype_id === kat) && (!q || b.name.toLowerCase().includes(q)));
  }, [biblioteka, szukaj, kat]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="przycisk-akcent"
          disabled={trwa || !doWyslania}
          onClick={() => akcja(() => wyslijTydzien(zawodnik.id, pon))}
          title={zawodnik.polaczony ? "" : "Zawodnik nie jest połączony z intervals.icu"}
        >
          Wyślij do intervals.icu ({doWyslania})
        </button>
        <button type="button" className="przycisk-jasny" onClick={() => doSchowka("kopiuj", elementy, "cały tydzień")}>
          Kopiuj tydzień
        </button>
        <button type="button" className="przycisk-jasny" onClick={() => doSchowka("wytnij", elementy, "cały tydzień")}>
          Wytnij tydzień
        </button>
        {schowek && (
          <>
            <button type="button" className="przycisk-jasny" disabled={trwa} onClick={() => wklejTu(pon)}>
              Wklej od poniedziałku
            </button>
            <button type="button" className="text-xs font-bold text-szary" onClick={() => ustawSchowek(null)}>
              wyczyść schowek ({schowek.elementy.length})
            </button>
          </>
        )}
        {!zawodnik.polaczony && <span className="text-xs text-ostrzezenie">Zawodnik niepołączony z intervals.icu – plan widoczny tylko w aplikacji.</span>}
      </div>
      {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}

      <ol className="m-0 grid list-none gap-2 p-0 lg:grid-cols-7">
        {dni.map(({ dzien, etykieta }) => {
          const el = elementy.filter((e) => e.day === dzien);
          const inn = inne.filter((e) => e.day === dzien);
          const tss = el.reduce((s, e) => s + (e.tss_est ?? 0), 0);
          return (
            <li
              key={dzien}
              className={`flex min-h-40 flex-col gap-2 rounded-[22px] bg-white p-2.5 shadow-[0_6px_20px_rgba(10,42,66,0.06)] ${dzien === dzis ? "ring-2 ring-akcent" : ""}`}
            >
              <div className="flex items-baseline justify-between gap-1">
                <span className="font-mono text-xs text-szary uppercase">{etykieta}</span>
                {tss > 0 && <span className="font-mono text-[11px] text-szary">TSS {liczbaPL(tss)}</span>}
              </div>

              {el.map((e) => (
                <div key={e.id} className="group flex flex-col gap-1 rounded-2xl border border-ramka bg-tlo-pole p-2">
                  <button
                    type="button"
                    className="text-left"
                    onClick={() => setPanel({ rodzaj: "edytor", t: { id: e.id, name: e.name, sport: e.sport, description: e.description, steps: e.steps, day: e.day } })}
                  >
                    <span className="block text-sm leading-tight font-bold">{e.name}</span>
                    <span className="block text-[12px] text-szary">
                      {SPORT[e.sport] ?? e.sport} · {czas(e.duration_secs)}
                      {e.tss_est ? ` · ${liczbaPL(e.tss_est)} TSS` : ""}
                    </span>
                  </button>
                  <div className="flex flex-wrap gap-1">
                    <Status e={e} />
                  </div>
                  <div className="flex gap-2.5 text-[11px] font-bold">
                    <button type="button" className="text-glowny" onClick={() => doSchowka("kopiuj", [e], e.name)}>
                      kopiuj
                    </button>
                    <button type="button" className="text-glowny" onClick={() => doSchowka("wytnij", [e], e.name)}>
                      wytnij
                    </button>
                    <button type="button" className="text-ostrzezenie" onClick={() => confirm(`Usunąć „${e.name}”?`) && akcja(() => usunTreningi([e.id]))}>
                      usuń
                    </button>
                  </div>
                </div>
              ))}

              {inn.map((x) => (
                <div key={x.id} className="flex flex-col gap-0.5 rounded-2xl border border-dashed border-ramka p-2">
                  <span className="text-sm leading-tight font-bold">{x.name}</span>
                  <span className="text-[12px] text-szary">
                    {SPORT[x.sport] ?? x.sport} · {czas(x.czas)}
                    {x.tss ? ` · ${liczbaPL(x.tss)} TSS` : ""}
                  </span>
                  <span className="flex flex-wrap gap-1">
                    {x.rodzaj === "intervals" ? (
                      <span className="znaczek bg-blekit text-glowny">z intervals.icu</span>
                    ) : (
                      <Link href={`/trener/raport/${zawodnik.id}?a=${x.aktywnosc}`} className="znaczek bg-tlo text-szary no-underline">
                        poza planem
                      </Link>
                    )}
                    {x.realizacja !== null && <span className="znaczek bg-[#E4F4EA] text-ok">{x.realizacja >= 0 ? procent(x.realizacja) : "wykonany"}</span>}
                  </span>
                </div>
              ))}

              <div className="mt-auto flex flex-wrap gap-x-2.5 gap-y-1 pt-1 text-[11px] font-bold">
                <button type="button" className="text-glowny" onClick={() => setPanel({ rodzaj: "edytor", t: nowy(dzien) })}>
                  + nowy
                </button>
                <button type="button" className="text-glowny" onClick={() => setPanel({ rodzaj: "biblioteka", dzien })}>
                  + z biblioteki
                </button>
                {schowek && (
                  <button type="button" className="text-akcent-ciemny" disabled={trwa} onClick={() => wklejTu(dzien)}>
                    wklej
                  </button>
                )}
                {el.length > 0 && (
                  <>
                    <button type="button" className="text-szary" onClick={() => doSchowka("kopiuj", el, `dzień ${etykieta}`)}>
                      kopiuj dzień
                    </button>
                    <button type="button" className="text-szary" onClick={() => doSchowka("wytnij", el, `dzień ${etykieta}`)}>
                      wytnij dzień
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {panel && (
        <div className="fixed inset-0 z-50 flex justify-end bg-atrament/30" onClick={() => setPanel(null)}>
          <div
            className="h-full w-full max-w-2xl overflow-y-auto bg-white p-5 shadow-2xl sm:rounded-l-[28px]"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            {panel.rodzaj === "edytor" ? (
              <EdytorTreningu
                key={panel.t.id ?? panel.t.day ?? "nowy"}
                tytul={panel.t.id ? "Edytuj trening" : "Nowy trening"}
                poczatek={panel.t}
                dni={dni}
                progi={progi}
                zamknij={() => setPanel(null)}
                zapisz={async (t) => {
                  const w = await zapiszTrening({ ...t, id: t.id ?? null, athlete_id: zawodnik.id, day: t.day ?? dzis });
                  setStan(w);
                  return w;
                }}
                zapiszWBibliotece={(t) => zapiszWBibliotece({ name: t.name, sport: t.sport, description: t.description, steps: t.steps })}
              />
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="naglowek">Biblioteka treningów</h2>
                  <button type="button" onClick={() => setPanel(null)} className="przycisk-jasny min-h-9 px-3" aria-label="Zamknij">
                    ×
                  </button>
                </div>
                <div className="flex gap-2">
                  <input className="pole" placeholder="Szukaj…" value={szukaj} onChange={(e) => setSzukaj(e.target.value)} />
                  <select className="pole w-auto" value={kat} onChange={(e) => setKat(e.target.value)} aria-label="Kategoria">
                    <option value="">Wszystkie</option>
                    {kategorie.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.parent_id ? `– ${k.name}` : k.name}
                      </option>
                    ))}
                  </select>
                </div>
                {zBiblioteki.length === 0 && (
                  <p className="m-0 text-sm text-szary">
                    Brak treningów. Zapisz trening w bibliotece z edytora albo dodaj w <Link href="/trener/biblioteka">Bibliotece</Link>.
                  </p>
                )}
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {zBiblioteki.map((b) => (
                    <li key={b.id}>
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-ramka p-3 text-left hover:border-glowny"
                        onClick={() =>
                          setPanel({
                            rodzaj: "edytor",
                            t: { name: b.name, sport: b.sport, description: b.description, steps: b.steps, day: panel.dzien, library_id: b.id },
                          })
                        }
                      >
                        <span className="flex flex-col">
                          <span className="font-bold">{b.name}</span>
                          <span className="text-[12px] text-szary">
                            {SPORT[b.sport] ?? b.sport} · {czas(b.duration_secs)}
                            {b.tss_est ? ` · ${liczbaPL(b.tss_est)} TSS` : ""}
                          </span>
                        </span>
                        <span className="text-xl font-bold text-glowny">+</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Status({ e }: { e: ElementPlanu }) {
  const w = e.wykonanie;
  return (
    <>
      {e.wysylka === "niewysłany" && <span className="znaczek bg-tlo text-szary">niewysłany</span>}
      {e.wysylka === "wysłany" && <span className="znaczek bg-blekit text-glowny">wysłany</span>}
      {e.wysylka === "zmieniony" && <span className="znaczek bg-ostrzezenie-tlo text-ostrzezenie">zmieniony</span>}
      {w === "pominięty" && <span className="znaczek bg-ostrzezenie-tlo text-ostrzezenie">pominięty</span>}
      {w && typeof w === "object" && <span className="znaczek bg-[#E4F4EA] text-ok">{w.realizacja !== null ? `wykonany ${procent(w.realizacja)}` : "wykonany"}</span>}
    </>
  );
}
