"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { zapiszProgram } from "@/app/silownia/actions";
import { Komunikat } from "@/components/Komunikat";
import { dataPL } from "@/lib/daty";
import { koniecCyklu, ktoryTydzien, MAKS_TYGODNI, nowaSesja } from "@/lib/silownia/programy";
import type { SkrotProgramu } from "@/lib/silownia/programy-serwer";
import type { Osoba } from "./Maksima";
import { Okno } from "./Okno";

const ImportProgramu = dynamic(() => import("./ImportProgramu").then((m) => m.ImportProgramu));

const kolejnosc = { aktywny: 0, szkic: 1, zakonczony: 2 };

function Karta({ p, href, dzis }: { p: SkrotProgramu; href: string; dzis: string }) {
  const t = p.status === "aktywny" && p.start_date ? ktoryTydzien(p.start_date, p.cycle_weeks, dzis) : null;
  const stan = !p.athlete_id ? null : t === null ? (p.status === "szkic" ? "szkic" : "zakończony") : t === 0 ? `start ${dataPL(p.start_date!)}` : t > p.cycle_weeks ? "cykl minął" : `tydzień ${t} z ${p.cycle_weeks}`;
  return (
    <li>
      <Link href={href} className="flex h-full flex-col gap-1 rounded-md border border-ramka px-3 py-2.5 text-atrament no-underline">
        <span className="flex items-start justify-between gap-2">
          <b>{p.name}</b>
          {stan && <span className={`znaczek shrink-0 ${p.status === "aktywny" ? "bg-ok-tlo text-ok" : "bg-tlo text-szary"}`}>{stan}</span>}
        </span>
        {p.goal && <span className="text-[13px] text-szary">{p.goal}</span>}
        <span className="text-[12px] text-szary">
          {p.cycle_weeks} tyg. · {p.sesje.length ? p.sesje.map((s) => `${s.label} (${s.cwiczen})`).join(", ") : "bez sesji"}
          {p.start_date ? ` · ${dataPL(p.start_date)} – ${dataPL(koniecCyklu(p.start_date, p.cycle_weeks))}` : ""}
        </span>
      </Link>
    </li>
  );
}

export function ListaProgramow({ baza, programy, zawodnicy, wybrany, dzis }: { baza: string; programy: SkrotProgramu[]; zawodnicy: Osoba[]; wybrany: string; dzis: string }) {
  const router = useRouter();
  const [zawodnik, setZawodnik] = useState(wybrany);
  const [zakonczone, setZakonczone] = useState(false);
  const [nowy, setNowy] = useState<{ dla: string } | null>(null);
  const [zPliku, setZPliku] = useState(false);
  const href = (id: string) => `${baza}/silownia?p=${id}`;
  const szablony = programy.filter((p) => !p.athlete_id);
  const widoczne = programy.filter((p) => p.athlete_id && (!zawodnik || p.athlete_id === zawodnik) && (zakonczone || p.status !== "zakonczony"));
  const ukryte = programy.filter((p) => p.athlete_id && (!zawodnik || p.athlete_id === zawodnik) && p.status === "zakonczony").length;
  const osoby = zawodnicy
    .filter((z) => !zawodnik || z.id === zawodnik)
    .map((z) => ({ z, lista: widoczne.filter((p) => p.athlete_id === z.id).sort((a, b) => kolejnosc[a.status] - kolejnosc[b.status]) }));
  return (
    <>
      <section className="karta flex flex-col gap-3" aria-label="Programy zawodników">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="naglowek mr-auto">Programy zawodników</h2>
          <select className="pole w-auto" value={zawodnik} onChange={(e) => setZawodnik(e.target.value)} aria-label="Zawodnik">
            <option value="">wszyscy zawodnicy</option>
            {zawodnicy.map((z) => (
              <option key={z.id} value={z.id}>
                {z.nazwa}
              </option>
            ))}
          </select>
          <button type="button" className="przycisk-jasny" onClick={() => setZPliku(true)}>
            Wgraj z Excela
          </button>
          <button type="button" className="przycisk" onClick={() => setNowy({ dla: zawodnik })}>
            + Nowy program
          </button>
        </div>
        {zawodnicy.length === 0 && <p className="m-0 text-sm text-szary">Nie ma jeszcze przypisanych zawodników. Szablony możesz układać już teraz.</p>}
        {osoby.map(({ z, lista }) => (
          <div key={z.id} className="flex flex-col gap-1.5">
            <h3 className="m-0 text-sm font-bold">{z.nazwa}</h3>
            {lista.length ? (
              <ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-2 xl:grid-cols-3">
                {lista.map((p) => (
                  <Karta key={p.id} p={p} href={href(p.id)} dzis={dzis} />
                ))}
              </ul>
            ) : (
              <p className="m-0 text-[13px] text-szary">brak programu</p>
            )}
          </div>
        ))}
        {ukryte > 0 && (
          <button type="button" className="self-start text-[13px] font-bold text-glowny" onClick={() => setZakonczone(!zakonczone)}>
            {zakonczone ? "Ukryj zakończone" : `Pokaż zakończone (${ukryte})`}
          </button>
        )}
      </section>
      <section className="karta flex flex-col gap-3" aria-label="Szablony">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="naglowek mr-auto">Szablony</h2>
          <button type="button" className="przycisk-jasny" onClick={() => setNowy({ dla: "" })}>
            + Nowy szablon
          </button>
        </div>
        {szablony.length ? (
          <ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-2 xl:grid-cols-3">
            {szablony.map((p) => (
              <Karta key={p.id} p={p} href={href(p.id)} dzis={dzis} />
            ))}
          </ul>
        ) : (
          <p className="m-0 text-sm text-szary">Szablon układasz raz, a potem przypisujesz wielu osobom. Każda dostaje własną kopię.</p>
        )}
      </section>
      {zPliku && <ImportProgramu zawodnicy={zawodnicy} dla={zawodnik} zamknij={() => setZPliku(false)} gotowe={(id) => router.push(href(id))} />}
      {nowy && <NowyProgram zawodnicy={zawodnicy} dla={nowy.dla} zamknij={() => setNowy(null)} gotowe={(id) => router.push(href(id))} />}
    </>
  );
}

function NowyProgram({ zawodnicy, dla: poczatek, zamknij, gotowe }: { zawodnicy: Osoba[]; dla: string; zamknij: () => void; gotowe: (id: string) => void }) {
  const [dla, setDla] = useState(poczatek);
  const [nazwa, setNazwa] = useState("");
  const [tygodni, setTygodni] = useState("6");
  const [sesji, setSesji] = useState("2");
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  return (
    <Okno tytul={dla ? "Nowy program" : "Nowy szablon"} zamknij={zamknij} szerokosc="max-w-md">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!nazwa.trim()) return setBlad("Wpisz nazwę programu.");
          start(async () => {
            try {
              const w = await zapiszProgram({ id: null, athlete_id: dla || null, name: nazwa, goal: "", notes: "", tygodni: Number(tygodni), updated_at: null, sesje: Array.from({ length: Number(sesji) }, (_, i) => nowaSesja(String.fromCharCode(65 + i))) });
              if (w.blad || !w.id) setBlad(w.blad ?? "Nie udało się utworzyć programu.");
              else gotowe(w.id);
            } catch {
              setBlad("Brak połączenia. Spróbuj ponownie.");
            }
          });
        }}
      >
        <label className="flex flex-col gap-1 text-[13px] text-szary">
          Nazwa
          <input className="pole" autoFocus value={nazwa} maxLength={120} placeholder="np. Siła – blok zimowy" onChange={(e) => setNazwa(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-[13px] text-szary">
          Dla kogo
          <select className="pole" value={dla} onChange={(e) => setDla(e.target.value)}>
            <option value="">szablon (przypiszesz go później)</option>
            {zawodnicy.map((z) => (
              <option key={z.id} value={z.id}>
                {z.nazwa}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-[13px] text-szary">
            Ile tygodni
            <input className="pole" type="number" min={1} max={MAKS_TYGODNI} value={tygodni} onChange={(e) => setTygodni(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-[13px] text-szary">
            Sesji w tygodniu
            <select className="pole" value={sesji} onChange={(e) => setSesji(e.target.value)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        {blad && <Komunikat rodzaj="blad">{blad}</Komunikat>}
        <button type="submit" className="przycisk self-start" disabled={trwa}>
          {trwa ? "Tworzę…" : "Utwórz i układaj"}
        </button>
      </form>
    </Okno>
  );
}
