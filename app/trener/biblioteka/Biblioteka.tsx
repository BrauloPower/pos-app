"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { EdytorTreningu, type Kategoria, type TreningWEdytorze } from "@/components/plan/EdytorTreningu";
import { czas, liczbaPL } from "@/lib/format-sport";
import { parsujKroki, SPORTY } from "@/lib/plan/kroki";
import { Schodki } from "@/components/plan/Schodki";
import { ImportSzablonow } from "./ImportSzablonow";
import { TreningZOpisu } from "./TreningZOpisu";
import { usunKategorie, usunZBiblioteki, zapiszKategorie, zapiszWBibliotece } from "../kalendarz/actions";

interface Pozycja {
  id: string;
  name: string;
  sport: string;
  category_id: string | null;
  subtype_id: string | null;
  description: string | null;
  steps: unknown;
  exercises?: unknown;
  duration_secs: number | null;
  tss_est: number | null;
}

const SPORT = Object.fromEntries(SPORTY.map((s) => [s.kod, s.nazwa])) as Record<string, string>;

export function Biblioteka({ treningi, kategorie, powrot, zawodnicy, wybrany }: { treningi: Pozycja[]; kategorie: Kategoria[]; powrot: { href: string; nazwa: string } | null; zawodnicy: { id: string; nazwa: string }[]; wybrany: string | null }) {
  const [edycja, setEdycja] = useState<TreningWEdytorze | null>(null);
  const [wgrywanie, setWgrywanie] = useState(false);
  const [zOpisu, setZOpisu] = useState(false);
  const [kat, setKat] = useState("");
  const [szukaj, setSzukaj] = useState("");
  const [stan, setStan] = useState<{ ok?: string; blad?: string }>({});
  const [trwa, start] = useTransition();
  const glowne = kategorie.filter((k) => !k.parent_id);
  const akcja = (f: () => Promise<{ ok?: string; blad?: string }>) => start(async () => setStan(await f()));

  const q = szukaj.trim().toLowerCase();
  const lista = treningi.filter((t) => (!kat || t.category_id === kat || t.subtype_id === kat) && (!q || t.name.toLowerCase().includes(q)));
  const nazwaKat = (id: string | null) => kategorie.find((k) => k.id === id)?.name;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col items-start gap-2">
          <Link href={powrot?.href ?? "/trener/kalendarz"} className="przycisk-jasny">
            ← {powrot ? `Wróć do: ${powrot.nazwa}` : "Kalendarz"}
          </Link>
          <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Biblioteka treningów</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="przycisk-jasny" onClick={() => setZOpisu(true)}>
            Trening z opisu (AI)
          </button>
          <button type="button" className="przycisk-jasny" onClick={() => setWgrywanie(true)}>
            Wgraj szablony (FIT, ZWO, MRC, ERG)
          </button>
          <button type="button" className="przycisk" onClick={() => setEdycja({ name: "", sport: "Ride", description: "", steps: [] })}>
            + Nowy trening
          </button>
        </div>
      </div>
      {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="karta flex flex-col gap-3">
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
          {lista.length === 0 && <p className="m-0 text-sm text-szary">Brak treningów.</p>}
          <ul className="m-0 grid list-none gap-1.5 p-0 xl:grid-cols-2">
            {lista.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 rounded-md border border-ramka px-2 py-1.5">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 flex-col text-left"
                  onClick={() =>
                    setEdycja({ id: t.id, name: t.name, sport: t.sport, description: t.description, steps: t.steps, exercises: t.exercises, duration_secs: t.duration_secs, tss_est: t.tss_est, category_id: t.category_id, subtype_id: t.subtype_id })
                  }
                >
                  <span className="font-bold">{t.name}</span>
                  <span className="text-[12px] text-szary">
                    {[SPORT[t.sport] ?? t.sport, nazwaKat(t.category_id), nazwaKat(t.subtype_id), czas(t.duration_secs), t.tss_est ? `${liczbaPL(t.tss_est)} TSS` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <Schodki kroki={parsujKroki(t.steps)} sport={t.sport} className="mt-1 h-5 w-full max-w-md" />
                </button>
                <button
                  type="button"
                  className="text-xs font-bold text-ostrzezenie"
                  disabled={trwa}
                  onClick={() => confirm(`Usunąć „${t.name}” z biblioteki?`) && akcja(() => usunZBiblioteki(t.id))}
                >
                  usuń
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="karta flex flex-col gap-3" aria-label="Kategorie">
          <h2 className="naglowek">Kategorie i podtypy</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {glowne.map((g) => (
              <li key={g.id} className="flex flex-col gap-1">
                <Wiersz k={g} akcja={akcja} />
                <ul className="m-0 flex list-none flex-col gap-1 pl-4">
                  {kategorie
                    .filter((p) => p.parent_id === g.id)
                    .map((p) => (
                      <li key={p.id}>
                        <Wiersz k={p} akcja={akcja} />
                      </li>
                    ))}
                  <li>
                    <Nowa rodzic={g.id} akcja={akcja} etykieta="+ podtyp" />
                  </li>
                </ul>
              </li>
            ))}
          </ul>
          <Nowa rodzic={null} akcja={akcja} etykieta="+ kategoria" />
        </section>
      </div>

      {zOpisu && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
          <div className="h-full w-full max-w-2xl bg-panel p-3 shadow-2xl sm:p-4" role="dialog" aria-modal="true" aria-label="Trening z opisu">
            <TreningZOpisu
              zawodnicy={zawodnicy}
              poczatkowy={wybrany}
              zamknij={() => setZOpisu(false)}
              otworz={(x) => setEdycja({ name: x.name, sport: x.sport, description: x.description, steps: x.steps, exercises: x.exercises, duration_secs: x.duration_secs, tss_est: x.tss_est })}
            />
          </div>
        </div>
      )}
      {wgrywanie && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
          <div className="h-full w-full max-w-3xl overflow-y-auto bg-panel p-3 shadow-2xl sm:p-4" role="dialog" aria-modal="true" aria-label="Wgraj szablony">
            <ImportSzablonow
              kategorie={kategorie}
              zamknij={() => setWgrywanie(false)}
              gotowe={(w) => {
                setStan(w);
                setWgrywanie(false);
              }}
            />
          </div>
        </div>
      )}
      {edycja && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={() => setEdycja(null)}>
          <div className="h-full w-full max-w-3xl overflow-y-auto bg-panel p-3 shadow-2xl sm:p-4" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <EdytorTreningu
              key={edycja.id ?? "nowy"}
              tytul={edycja.id ? "Edytuj trening w bibliotece" : "Nowy trening w bibliotece"}
              poczatek={edycja}
              kategorie={kategorie}
              zamknij={() => setEdycja(null)}
              zapisz={async (t) => {
                const w = await zapiszWBibliotece({ ...t, id: t.id ?? null });
                setStan(w);
                return w;
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}

type Akcja = (f: () => Promise<{ ok?: string; blad?: string }>) => void;

function Wiersz({ k, akcja }: { k: Kategoria; akcja: Akcja }) {
  const [nazwa, setNazwa] = useState(k.name);
  return (
    <div className="flex items-center gap-2">
      <input className="pole py-1.5" value={nazwa} onChange={(e) => setNazwa(e.target.value)} aria-label="Nazwa kategorii" />
      {nazwa !== k.name && (
        <button type="button" className="text-xs font-bold text-glowny" onClick={() => akcja(() => zapiszKategorie({ id: k.id, name: nazwa }))}>
          zapisz
        </button>
      )}
      <button
        type="button"
        className="text-xs font-bold text-ostrzezenie"
        onClick={() => confirm(`Usunąć „${k.name}”${k.parent_id ? "" : " razem z podtypami"}?`) && akcja(() => usunKategorie(k.id))}
        aria-label={`Usuń ${k.name}`}
      >
        ×
      </button>
    </div>
  );
}

function Nowa({ rodzic, akcja, etykieta }: { rodzic: string | null; akcja: Akcja; etykieta: string }) {
  const [nazwa, setNazwa] = useState("");
  return (
    <div className="flex items-center gap-2">
      <input className="pole py-1.5" placeholder={etykieta.replace("+ ", "Nowy ")} value={nazwa} onChange={(e) => setNazwa(e.target.value)} />
      <button
        type="button"
        className="text-xs font-bold whitespace-nowrap text-glowny"
        disabled={!nazwa.trim()}
        onClick={() => {
          akcja(() => zapiszKategorie({ name: nazwa, parent_id: rodzic }));
          setNazwa("");
        }}
      >
        {etykieta}
      </button>
    </div>
  );
}
