"use client";

import { useRef, useState } from "react";
import { cwiczeniaZArkusza, czyNaglowek, POLA, pusteCwiczenie, type Cwiczenie } from "@/lib/plan/cwiczenia";
import { BladPliku, czytajXlsx, type Arkusz } from "@/lib/plan/xlsx";

const SIATKA = "sm:grid-cols-[1.4rem_minmax(0,2.2fr)_3.2rem_6.6rem_6.6rem_4.2rem_minmax(0,1.6fr)_4.4rem]";

/** Edycja listy ćwiczeń; plik z Excela wypełnia tabelę, więc można go sprawdzić i poprawić przed zapisem. */
export function TabelaCwiczen({ lista, zmien, nazwaZPliku }: { lista: Cwiczenie[]; zmien: (l: Cwiczenie[]) => void; nazwaZPliku: (n: string) => void }) {
  const plik = useRef<HTMLInputElement>(null);
  const [arkusze, setArkusze] = useState<{ nazwa: string; lista: Arkusz[]; wybrany: number } | null>(null);
  const [poprzednia, setPoprzednia] = useState<Cwiczenie[] | null>(null);
  const [stan, setStan] = useState<{ ok?: string; blad?: string }>({});

  const wstaw = (nazwa: string, a: Arkusz[], i: number) => {
    const w = cwiczeniaZArkusza(a[i].wiersze);
    setArkusze({ nazwa, lista: a, wybrany: i });
    if (!w.cwiczenia.length) return setStan({ blad: `W arkuszu „${a[i].nazwa}” nie znaleziono ćwiczeń. Porównaj plik ze wzorem.` });
    const ile = w.cwiczenia.filter((c) => !czyNaglowek(c)).length;
    if (!poprzednia && lista.some((c) => c.nazwa)) setPoprzednia(lista);
    zmien(w.cwiczenia);
    nazwaZPliku(w.tytul ?? (a.length > 1 ? a[i].nazwa : nazwa.replace(/\.xlsx$/i, "").replace(/[_]+/g, " ")));
    setStan({ ok: `Odczytano ćwiczenia: ${ile}.${w.naglowki ? "" : " Plik nie ma nagłówków, więc przyjąłem kolejność kolumn ze wzoru."} Sprawdź je przed zapisem.` });
  };

  const wczytaj = async (f: File | undefined) => {
    if (!f) return;
    setStan({});
    try {
      wstaw(f.name, await czytajXlsx(await f.arrayBuffer()), 0);
    } catch (e) {
      setArkusze(null);
      setStan({ blad: e instanceof BladPliku ? e.message : "Nie udało się odczytać pliku. Zapisz go w Excelu jako .xlsx i spróbuj ponownie." });
    } finally {
      if (plik.current) plik.current.value = "";
    }
  };

  const ustaw = (i: number, pole: keyof Cwiczenie, v: string) => zmien(lista.map((c, j) => (j === i ? { ...c, [pole]: v, ...(pole === "nazwa" ? { cw: undefined } : {}) } : c)));
  // Po zmianie kolejności numery z programu (2a, 2b) przestają pasować, więc liczymy od nowa
  const bezNumerow = (l: Cwiczenie[]) => l.map((c) => ({ ...c, nr: undefined }));
  const przesun = (i: number, o: number) => {
    const l = [...lista];
    [l[i], l[i + o]] = [l[i + o], l[i]];
    zmien(bezNumerow(l));
  };
  let nr = 0;

  return (
    <fieldset
      className="m-0 flex min-w-0 flex-col gap-1.5 rounded-md border border-ramka px-2.5 py-2"
      onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        void wczytaj(e.dataTransfer.files[0]);
      }}
    >
      <legend className="px-1 text-[12px] font-bold">Ćwiczenia</legend>
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <button type="button" className="przycisk-jasny min-h-8 px-2.5" onClick={() => plik.current?.click()}>
          Wgraj z Excela
        </button>
        <input ref={plik} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => void wczytaj(e.target.files?.[0])} aria-label="Plik Excel z treningiem" />
        <a href="/wzor-treningu-silowego.xlsx" download className="font-bold">
          Pobierz wzór
        </a>
        {arkusze && arkusze.lista.length > 1 && (
          <label className="flex items-center gap-1.5">
            arkusz
            <select className="pole w-auto py-1" value={arkusze.wybrany} onChange={(e) => wstaw(arkusze.nazwa, arkusze.lista, Number(e.target.value))}>
              {arkusze.lista.map((a, i) => (
                <option key={i} value={i}>
                  {a.nazwa}
                </option>
              ))}
            </select>
          </label>
        )}
        {poprzednia && (
          <button
            type="button"
            className="font-bold text-glowny"
            onClick={() => {
              zmien(poprzednia);
              setPoprzednia(null);
              setArkusze(null);
              setStan({});
            }}
          >
            Przywróć poprzednie
          </button>
        )}
      </div>
      {stan.ok && (
        <p role="status" className="m-0 rounded-md bg-ok-tlo px-2.5 py-1.5 text-[12px] text-ok">
          {stan.ok}
        </p>
      )}
      {stan.blad && (
        <p role="alert" className="m-0 rounded-md bg-ostrzezenie-tlo px-2.5 py-1.5 text-[12px] text-ostrzezenie">
          {stan.blad}
        </p>
      )}

      {lista.length > 0 && (
        <div className={`hidden gap-1.5 text-[11px] text-szary sm:grid ${SIATKA}`} aria-hidden>
          <span>#</span>
          {POLA.map((p) => (
            <span key={p.pole} className="truncate">
              {p.nazwa}
            </span>
          ))}
          <span />
        </div>
      )}
      {lista.map((c, i) => {
        const naglowek = czyNaglowek(c);
        if (!naglowek) nr++;
        return (
          <div key={i} className={`grid grid-cols-4 items-center gap-1.5 border-t border-linia pt-1.5 sm:border-0 sm:pt-0 ${SIATKA}`}>
            <span className="hidden font-mono text-[12px] text-szary sm:block">{naglowek ? "" : (c.nr ?? nr)}</span>
            {POLA.map((p) => (
              <input
                key={p.pole}
                className={`pole min-w-0 px-2 py-1 ${p.pole === "nazwa" ? "col-span-4 sm:col-span-1" : p.pole === "uwagi" ? "col-span-3 sm:col-span-1" : ""} ${p.pole === "nazwa" ? "font-bold" : "sm:placeholder:text-transparent"}`}
                value={c[p.pole]}
                maxLength={p.max}
                placeholder={p.pole === "nazwa" ? p.przyklad : p.pole === "powt" ? "powt." : p.nazwa.split(" ")[0].toLowerCase()}
                aria-label={`${p.nazwa}, wiersz ${i + 1}`}
                onChange={(e) => ustaw(i, p.pole, e.target.value)}
              />
            ))}
            <span className="flex justify-end gap-0.5">
              <button type="button" className="min-h-7 min-w-6 text-szary disabled:opacity-30" disabled={i === 0} onClick={() => przesun(i, -1)} aria-label={`Wyżej: ${c.nazwa || "wiersz"}`}>
                ↑
              </button>
              <button type="button" className="min-h-7 min-w-6 text-szary disabled:opacity-30" disabled={i === lista.length - 1} onClick={() => przesun(i, 1)} aria-label={`Niżej: ${c.nazwa || "wiersz"}`}>
                ↓
              </button>
              <button type="button" className="min-h-7 min-w-6 font-bold text-ostrzezenie" onClick={() => zmien(bezNumerow(lista.filter((_, j) => j !== i)))} aria-label={`Usuń: ${c.nazwa || "wiersz"}`}>
                ×
              </button>
            </span>
          </div>
        );
      })}
      <button type="button" className="self-start text-[12px] font-bold text-glowny" onClick={() => zmien([...bezNumerow(lista), pusteCwiczenie()])}>
        + dodaj ćwiczenie
      </button>
      {lista.length > 0 && <span className="text-[11px] text-szary">Wiersz z samą nazwą będzie nagłówkiem, np. „Rozgrzewka”.</span>}
    </fieldset>
  );
}
