"use client";

import { useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import type { Kategoria } from "@/components/plan/EdytorTreningu";
import { tekstNaCzas } from "@/components/plan/EdytorSchodkow";
import { Schodki } from "@/components/plan/Schodki";
import { czas, liczbaPL } from "@/lib/format-sport";
import { BladPliku, potrzebneProgi, przelicz, wczytajSzablon, type Prog, type Progi, type Szablon } from "@/lib/plan/import";
import { opisKroku, podsumuj, SPORTY } from "@/lib/plan/kroki";
import { importujSzablony } from "../kalendarz/actions";

const MAKS_PLIK = 2 * 1024 * 1024;
const MAKS_PLIKOW = 100;
const POLA: { prog: Prog; etykieta: string; przyklad: string }[] = [
  { prog: "ftp", etykieta: "FTP (W)", przyklad: "np. 250" },
  { prog: "lthr", etykieta: "Tętno progowe (bpm)", przyklad: "np. 168" },
  { prog: "hrmax", etykieta: "Tętno maks. (bpm)", przyklad: "np. 188" },
  { prog: "tempoBieg", etykieta: "Tempo progowe biegu (min/km)", przyklad: "np. 4:15" },
  { prog: "tempoPlywanie", etykieta: "Tempo progowe pływania (min/100 m)", przyklad: "np. 1:40" },
];
const NAZWA_PROGU = Object.fromEntries(POLA.map((p) => [p.prog, p.etykieta.replace(/ \(.*/, "")])) as Record<Prog, string>;
const KATEGORIA_SPORTU: Record<string, string> = { Ride: "Rower", Run: "Bieg", Swim: "Pływanie", WeightTraining: "Siłownia" };

type Pozycja = { klucz: string; plik: string; blad?: string; szablon?: Szablon; nazwa: string; wybrany: boolean; kategoria: string };

export function ImportSzablonow({
  kategorie,
  zamknij,
  gotowe,
}: {
  kategorie: Kategoria[];
  zamknij: () => void;
  gotowe: (w: { ok?: string; blad?: string }) => void;
}) {
  const [pozycje, setPozycje] = useState<Pozycja[]>([]);
  const [teksty, setTeksty] = useState<Partial<Record<Prog, string>>>({});
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();

  const progi: Progi = {};
  for (const { prog } of POLA) {
    const t = teksty[prog] ?? "";
    const n = prog.startsWith("tempo") ? tekstNaCzas(t) : Number(t);
    // ftp / tętno: rozsądne wartości, żeby literówka nie przeliczyła celów
    progi[prog] = n && (prog === "ftp" ? n >= 50 && n <= 600 : prog === "lthr" || prog === "hrmax" ? n >= 80 && n <= 230 : n >= 30 && n <= 900) ? n : null;
  }
  const zmien = (klucz: string, z: Partial<Pozycja>) => setPozycje((p) => p.map((x) => (x.klucz === klucz ? { ...x, ...z } : x)));

  const wczytaj = async (pliki: File[]) => {
    setBlad(pliki.length > MAKS_PLIKOW ? `Wczytano pierwsze ${MAKS_PLIKOW} plików.` : "");
    const nowe = await Promise.all(
      pliki.slice(0, MAKS_PLIKOW).map(async (f, i): Promise<Pozycja> => {
        const baza = { klucz: `${Date.now()}-${i}`, plik: f.name, nazwa: "", wybrany: false, kategoria: "" };
        try {
          if (f.size > MAKS_PLIK) throw new BladPliku("Plik jest za duży na szablon treningu (maks. 2 MB).");
          const s = wczytajSzablon(f.name, await f.arrayBuffer());
          const kat = kategorie.find((k) => !k.parent_id && k.name === KATEGORIA_SPORTU[s.sport]);
          return { ...baza, szablon: s, nazwa: s.nazwa, wybrany: true, kategoria: kat?.id ?? "" };
        } catch (e) {
          return { ...baza, blad: e instanceof BladPliku ? e.message : "Nie udało się odczytać pliku." };
        }
      })
    );
    setPozycje((p) => [...p, ...nowe]);
  };

  const potrzebne = new Set(pozycje.flatMap((p) => (p.szablon ? potrzebneProgi(p.szablon) : [])));
  const przeliczone = new Map(pozycje.map((p) => [p.klucz, p.szablon ? przelicz(p.szablon, progi) : null]));
  const doZapisu = pozycje.filter((p) => p.wybrany && p.nazwa.trim() && przeliczone.get(p.klucz));

  const zapisz = () =>
    start(async () => {
      const w = await importujSzablony(
        doZapisu.slice(0, MAKS_PLIKOW).map((p) => {
          const k = kategorie.find((x) => x.id === p.kategoria);
          return {
            name: p.nazwa,
            sport: p.szablon!.sport,
            description: p.szablon!.opis,
            steps: przeliczone.get(p.klucz)!,
            category_id: k?.parent_id ?? k?.id ?? null,
            subtype_id: k?.parent_id ? k.id : null,
          };
        })
      );
      if (w.ok) gotowe(w);
      else setBlad(w.blad ?? "Nie udało się zapisać szablonów.");
    });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-base font-extrabold">Wgraj szablony treningów</h2>
        <button type="button" onClick={zamknij} className="przycisk-jasny px-2.5" aria-label="Zamknij">
          ×
        </button>
      </div>
      <label
        className="flex cursor-pointer flex-col items-center gap-1 rounded-md border border-dashed border-glowny bg-tlo-pole px-3 py-6 text-center focus-within:ring-2 focus-within:ring-akcent"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void wczytaj([...e.dataTransfer.files]);
        }}
      >
        <span className="font-bold">Przeciągnij pliki albo kliknij, aby wybrać</span>
        <span className="text-[12px] text-szary">FIT, ZWO, MRC, ERG · kilka naraz</span>
        <input
          type="file"
          multiple
          accept=".fit,.zwo,.mrc,.erg"
          className="sr-only"
          onChange={(e) => {
            void wczytaj([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
      </label>
      <p className="m-0 text-[12px] text-szary">
        W TrainingPeaks otwórz zaplanowany trening i wybierz „Export”. Plik z zegarka po treningu to zapis wykonania, więc nie będzie szablonem.
      </p>

      {potrzebne.size > 0 && (
        <fieldset className="m-0 flex flex-wrap items-end gap-3 rounded-md border border-ramka bg-ostrzezenie-tlo px-2.5 py-2">
          <legend className="px-1 text-[12px] font-bold">Progi, dla których powstały pliki</legend>
          {POLA.filter((p) => potrzebne.has(p.prog)).map((p) => (
            <label key={p.prog} className="flex flex-col gap-0.5">
              <span className="etykieta">{p.etykieta}</span>
              <input
                className="pole w-36 py-1.5"
                value={teksty[p.prog] ?? ""}
                placeholder={p.przyklad}
                onChange={(e) => setTeksty({ ...teksty, [p.prog]: e.target.value.replace(/[^\d:]/g, "").slice(0, 7) })}
              />
            </label>
          ))}
          <span className="basis-full text-[12px]">Zamienimy waty, tętno i tempo z plików na % progu, żeby szablon pasował do każdego zawodnika.</span>
        </fieldset>
      )}

      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {pozycje.map((p) => {
          const kroki = przeliczone.get(p.klucz) ?? null;
          const s = p.szablon;
          if (!s)
            return (
              <li key={p.klucz} className="rounded-md bg-ostrzezenie-tlo px-2.5 py-2 text-[13px]">
                <span className="block font-mono text-[12px] break-all text-szary">{p.plik}</span>
                <span className="font-bold text-ostrzezenie">Pominięty: {p.blad}</span>
              </li>
            );
          const sum = kroki ? podsumuj(kroki) : null;
          const brak = potrzebneProgi(s).filter((x) => !progi[x]);
          return (
            <li key={p.klucz} className="flex flex-col gap-1.5 rounded-md border border-ramka px-2.5 py-2">
              <span className="font-mono text-[12px] break-all text-szary">{p.plik}</span>
              <div className="flex flex-wrap items-center gap-2">
                <input type="checkbox" className="h-4 w-4" checked={p.wybrany} aria-label={`Zapisz szablon ${p.nazwa}`} onChange={(e) => zmien(p.klucz, { wybrany: e.target.checked })} />
                <input className="pole min-w-40 flex-1 py-1.5 font-bold" value={p.nazwa} maxLength={120} aria-label="Nazwa szablonu" onChange={(e) => zmien(p.klucz, { nazwa: e.target.value })} />
                <select className="pole w-auto py-1.5" value={p.kategoria} aria-label="Kategoria" onChange={(e) => zmien(p.klucz, { kategoria: e.target.value })}>
                  <option value="">bez kategorii</option>
                  {kategorie
                    .filter((k) => !k.parent_id)
                    .flatMap((g) => [g, ...kategorie.filter((k) => k.parent_id === g.id)])
                    .map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.parent_id ? `– ${k.name}` : k.name}
                      </option>
                    ))}
                </select>
              </div>
              {kroki && sum ? (
                <>
                  <span className="text-[12px] text-szary">
                    {[
                      SPORTY.find((x) => x.kod === s.sport)?.nazwa,
                      sum.sekundy ? czas(sum.sekundy) : null,
                      sum.metry ? `${liczbaPL(sum.metry)} m` : null,
                      sum.tss ? `${sum.tss} TSS` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <Schodki kroki={kroki} sport={s.sport} className="h-10 w-full" />
                  <details className="text-[12px]">
                    <summary className="cursor-pointer font-bold text-glowny">Kroki</summary>
                    <ol className="m-0 flex flex-col gap-0.5 pt-1 pl-5">
                      {kroki.map((e, i) => (
                        <li key={i}>
                          {e.typ === "blok" ? (
                            <>
                              <b>{e.powtorzenia}×</b> {e.kroki.map((k) => opisKroku(k, undefined, s.sport)).join(" / ")}
                            </>
                          ) : (
                            opisKroku(e, undefined, s.sport)
                          )}
                        </li>
                      ))}
                    </ol>
                  </details>
                </>
              ) : (
                <span className="text-[13px] font-bold text-ostrzezenie">Uzupełnij powyżej: {brak.map((x) => NAZWA_PROGU[x]).join(", ")}.</span>
              )}
              {s.uwagi.map((u) => (
                <span key={u} className="text-[12px] text-ostrzezenie">
                  {u}
                </span>
              ))}
            </li>
          );
        })}
      </ul>

      {blad && <Komunikat rodzaj="blad">{blad}</Komunikat>}
      {pozycje.length > 0 && (
        <button type="button" className="przycisk self-start" disabled={trwa || !doZapisu.length} onClick={zapisz}>
          {trwa ? "Zapisuję…" : `Zapisz w bibliotece (${doZapisu.length})`}
        </button>
      )}
    </div>
  );
}
