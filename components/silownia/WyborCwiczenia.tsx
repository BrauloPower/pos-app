"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { zapiszCwiczenie } from "@/app/cwiczenia/actions";
import { pelnaNazwa, uprosc, type Cwiczenie } from "@/lib/silownia/cwiczenia";

export type CwiczenieNaLiscie = Pick<Cwiczenie, "id" | "name" | "name_pl" | "muscle_group" | "video_url" | "animation_path" | "archived_at">;

/** Wyszukiwarka ćwiczeń po polsku i angielsku. Brakujące ćwiczenie można dodać od razu, bez wychodzenia z programu. */
export function WyborCwiczenia({ cwiczenia, wybierz, dodano, podpowiedz = "Dodaj ćwiczenie – zacznij pisać nazwę…" }: { cwiczenia: CwiczenieNaLiscie[]; wybierz: (id: string) => void; dodano: (c: CwiczenieNaLiscie) => void; podpowiedz?: string }) {
  const id = useId();
  const [tekst, setTekst] = useState("");
  const [otwarte, setOtwarte] = useState(false);
  const [aktywny, setAktywny] = useState(0);
  const [nowe, setNowe] = useState<{ name: string; name_pl: string; video_url: string } | null>(null);
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  const q = uprosc(tekst);
  const lista = useMemo(() => {
    const slowa = q.split(" ").filter(Boolean);
    const pasuje = cwiczenia.filter((c) => !c.archived_at && slowa.every((s) => uprosc(pelnaNazwa(c)).includes(s)));
    return pasuje.sort((a, b) => Number(uprosc(b.name).startsWith(q)) - Number(uprosc(a.name).startsWith(q)) || a.name.localeCompare(b.name)).slice(0, 8);
  }, [cwiczenia, q]);
  const ile = lista.length + (q ? 1 : 0); // ostatnia pozycja: „dodaj nowe”

  const uzyj = (i: number) => {
    if (i < lista.length) {
      wybierz(lista[i].id);
      setTekst("");
      setAktywny(0);
    } else if (q) {
      setBlad("");
      setNowe({ name: tekst.trim(), name_pl: "", video_url: "" });
    }
    setOtwarte(false);
  };
  const dodaj = () =>
    start(async () => {
      if (!nowe) return;
      setBlad("");
      try {
        const w = await zapiszCwiczenie({ ...nowe, animation_credit: "", muscle_group: "", equipment: "", technique: "", mistakes: "", primary_muscles: [], secondary_muscles: [], progression_group: "brak", easier_exercise_id: "", harder_exercise_id: "" });
        if (w.blad || !w.id) return setBlad(w.blad ?? "Nie udało się dodać ćwiczenia.");
        dodano({ id: w.id, name: nowe.name.trim(), name_pl: nowe.name_pl.trim() || null, video_url: nowe.video_url.trim() || null, muscle_group: null, animation_path: null, archived_at: null });
        wybierz(w.id);
        setNowe(null);
        setTekst("");
      } catch {
        setBlad("Brak połączenia. Spróbuj ponownie.");
      }
    });

  if (nowe)
    return (
      <div className="flex flex-col gap-2 rounded-md border border-ramka p-2.5" role="group" aria-label="Nowe ćwiczenie">
        <div className="grid gap-2 md:grid-cols-3">
          {(
            [
              ["name", "Nazwa angielska", "np. Bulgarian Split Squat"],
              ["name_pl", "Polskie tłumaczenie", "np. przysiad bułgarski"],
              ["video_url", "Link do YouTube (opcjonalnie)", "https://youtu.be/…"],
            ] as const
          ).map(([pole, etykieta, przyklad]) => (
            <label key={pole} className="flex flex-col gap-1 text-[12px] text-szary">
              {etykieta}
              <input
                className="pole py-1.5"
                value={nowe[pole]}
                autoFocus={pole === "name_pl"}
                maxLength={pole === "video_url" ? 500 : 120}
                placeholder={przyklad}
                onChange={(e) => setNowe({ ...nowe, [pole]: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  dodaj();
                }}
              />
            </label>
          ))}
        </div>
        {blad && (
          <p role="alert" className="m-0 text-[13px] font-semibold text-ostrzezenie">
            {blad}
          </p>
        )}
        <div className="flex gap-2">
          <button type="button" className="przycisk min-h-8 px-3" disabled={trwa} onClick={dodaj}>
            {trwa ? "Dodaję…" : "Dodaj do biblioteki i tutaj"}
          </button>
          <button type="button" className="przycisk-jasny min-h-8 px-3" disabled={trwa} onClick={() => setNowe(null)}>
            Anuluj
          </button>
        </div>
      </div>
    );

  return (
    <div className="relative max-w-xl">
      <input
        className="pole"
        role="combobox"
        aria-expanded={otwarte && ile > 0}
        aria-controls={`${id}-lista`}
        aria-activedescendant={otwarte && ile > 0 ? `${id}-${aktywny}` : undefined}
        aria-label="Dodaj ćwiczenie"
        placeholder={podpowiedz}
        value={tekst}
        onChange={(e) => {
          setTekst(e.target.value);
          setOtwarte(true);
          setAktywny(0);
        }}
        onFocus={() => setOtwarte(true)}
        onBlur={() => setOtwarte(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOtwarte(true);
            if (ile) setAktywny((a) => (a + (e.key === "ArrowDown" ? 1 : ile - 1)) % ile);
          } else if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            if (otwarte && ile) uzyj(aktywny);
          } else if (e.key === "Escape" && otwarte) {
            e.stopPropagation();
            setOtwarte(false);
          }
        }}
      />
      {otwarte && ile > 0 && (
        <ul id={`${id}-lista`} role="listbox" className="absolute top-full right-0 left-0 z-30 m-0 mt-1 max-h-80 list-none overflow-y-auto rounded-md border border-ramka bg-panel p-1 shadow-2xl">
          {lista.map((c, i) => (
            <li key={c.id} id={`${id}-${i}`} role="option" aria-selected={i === aktywny} className={`cursor-pointer rounded px-2.5 py-1.5 text-sm ${i === aktywny ? "bg-wybrany" : ""}`} onMouseEnter={() => setAktywny(i)} onMouseDown={(e) => (e.preventDefault(), uzyj(i))}>
              <b>{c.name}</b>
              {c.name_pl && <span className="text-szary"> ({c.name_pl})</span>}
              {c.muscle_group && <span className="text-[12px] text-szary"> · {c.muscle_group}</span>}
            </li>
          ))}
          {q && (
            <li id={`${id}-${lista.length}`} role="option" aria-selected={aktywny === lista.length} className={`cursor-pointer rounded px-2.5 py-1.5 text-sm font-semibold text-glowny ${aktywny === lista.length ? "bg-wybrany" : ""}`} onMouseEnter={() => setAktywny(lista.length)} onMouseDown={(e) => (e.preventDefault(), uzyj(lista.length))}>
              + Dodaj nowe ćwiczenie „{tekst.trim()}”
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
