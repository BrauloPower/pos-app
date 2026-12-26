"use client";

import { useMemo, useState } from "react";
import { Komunikat } from "@/components/Komunikat";
import { GRUPY_PROGRESJI, pelnaNazwa, PODPOWIEDZI_MIESNI, PODPOWIEDZI_PARTII, PODPOWIEDZI_SPRZETU, uprosc, type Cwiczenie, type DaneCwiczenia } from "@/lib/silownia/cwiczenia";
import { EdytorCwiczenia } from "./EdytorCwiczenia";
import { KartaCwiczenia } from "./KartaCwiczenia";

type Wynik = { ok?: string; blad?: string };

const unikalne = (t: (string | null)[]) => [...new Set(t.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, "pl"));

const PUSTE: DaneCwiczenia = { name: "", name_pl: "", video_url: "", animation_credit: "", muscle_group: "", equipment: "", technique: "", mistakes: "", primary_muscles: [], secondary_muscles: [], progression_group: "brak", easier_exercise_id: "", harder_exercise_id: "" };

export function BibliotekaCwiczen({ cwiczenia, mozeUsuwac }: { cwiczenia: Cwiczenie[]; mozeUsuwac: boolean }) {
  const [edycja, setEdycja] = useState<DaneCwiczenia | null>(null);
  const [podglad, setPodglad] = useState<string | null>(null);
  const [archiwum, setArchiwum] = useState(false);
  const [szukaj, setSzukaj] = useState("");
  const [partia, setPartia] = useState("");
  const [sprzet, setSprzet] = useState("");
  const [progresja, setProgresja] = useState("");
  const [bezFilmu, setBezFilmu] = useState(false);
  const [stan, setStan] = useState<Wynik>({});

  const nazwy = useMemo(() => new Map(cwiczenia.map((c) => [c.id, pelnaNazwa(c)])), [cwiczenia]);
  const partie = unikalne(cwiczenia.map((c) => c.muscle_group));
  const sprzety = unikalne(cwiczenia.map((c) => c.equipment));
  const wArchiwum = cwiczenia.filter((c) => c.archived_at).length;
  const q = uprosc(szukaj);
  const lista = cwiczenia.filter(
    (c) =>
      !!c.archived_at === archiwum &&
      (!q || uprosc(pelnaNazwa(c)).includes(q)) &&
      (!partia || c.muscle_group === partia) &&
      (!sprzet || c.equipment === sprzet) &&
      (!progresja || c.progression_group === progresja) &&
      (!bezFilmu || !(c.video_url || c.animation_path))
  );
  const filtry = !!(q || partia || sprzet || progresja || bezFilmu);

  const ogladane = cwiczenia.find((c) => c.id === podglad);
  const edytuj = (c: Cwiczenie) => {
    setPodglad(null);
    setEdycja({
      id: c.id,
      name: c.name,
      name_pl: c.name_pl ?? "",
      video_url: c.video_url ?? "",
      animation_credit: c.animation_credit ?? "",
      muscle_group: c.muscle_group ?? "",
      equipment: c.equipment ?? "",
      technique: c.technique ?? "",
      mistakes: c.mistakes ?? "",
      primary_muscles: c.primary_muscles ?? [],
      secondary_muscles: c.secondary_muscles ?? [],
      progression_group: c.progression_group,
      easier_exercise_id: c.easier_exercise_id ?? "",
      harder_exercise_id: c.harder_exercise_id ?? "",
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Ćwiczenia</h1>
        <button type="button" className="przycisk" onClick={() => setEdycja({ ...PUSTE })}>
          + Nowe ćwiczenie
        </button>
      </div>
      {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}

      <section className="karta flex flex-col gap-3" aria-label="Lista ćwiczeń">
        <div className="flex flex-wrap items-center gap-2">
          <input className="pole min-w-44 flex-1" type="search" placeholder="Szukaj ćwiczenia…" aria-label="Szukaj ćwiczenia" value={szukaj} onChange={(e) => setSzukaj(e.target.value)} />
          <Filtr nazwa="Partia" wartosc={partia} zmien={setPartia} opcje={partie.map((p) => [p, p])} />
          <Filtr nazwa="Sprzęt" wartosc={sprzet} zmien={setSprzet} opcje={sprzety.map((p) => [p, p])} />
          <Filtr nazwa="Progresja" wartosc={progresja} zmien={setProgresja} opcje={GRUPY_PROGRESJI.map((g) => [g.kod, g.nazwa])} />
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-5 accent-akcent" checked={bezFilmu} onChange={(e) => setBezFilmu(e.target.checked)} />
            Bez filmu
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Zakres listy">
          {([false, true] as const).map((a) => (
            <button
              key={String(a)}
              type="button"
              aria-pressed={archiwum === a}
              onClick={() => setArchiwum(a)}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${archiwum === a ? "bg-wybrany text-white" : "text-szary hover:bg-tlo"}`}
            >
              {a ? `Archiwum (${wArchiwum})` : `Aktywne (${cwiczenia.length - wArchiwum})`}
            </button>
          ))}
          {filtry && <span className="text-sm text-szary">Pasuje: {lista.length}</span>}
        </div>

        {lista.length === 0 && (
          <p className="m-0 py-4 text-sm text-szary">
            {filtry ? "Nic nie pasuje do filtrów." : archiwum ? "Archiwum jest puste." : "Biblioteka jest pusta. Dodaj pierwsze ćwiczenie."}
          </p>
        )}
        <ul className="m-0 grid list-none gap-1.5 p-0 md:grid-cols-2 xl:grid-cols-3">
          {lista.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-3 rounded-md border border-ramka px-3 py-2">
              <button type="button" className="flex min-w-0 flex-1 flex-col gap-0.5 text-left" onClick={() => setPodglad(c.id)}>
                <span className="break-words">
                  <span className="font-bold">{c.name}</span>
                  {c.name_pl && <span className="text-szary"> ({c.name_pl})</span>}
                </span>
                <span className="text-[12px] text-szary">{[c.muscle_group, c.equipment].filter(Boolean).join(" · ") || "Bez opisu"}</span>
                {(c.easier_exercise_id || c.harder_exercise_id) && (
                  <span className="text-[12px] text-szary">
                    {[c.easier_exercise_id && `łatwiej: ${nazwy.get(c.easier_exercise_id) ?? "?"}`, c.harder_exercise_id && `trudniej: ${nazwy.get(c.harder_exercise_id) ?? "?"}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </button>
              {c.animation_path && <span className="znaczek shrink-0 bg-ok-tlo text-ok">film 3D</span>}
              {c.video_url ? (
                <a href={c.video_url} target="_blank" rel="noopener noreferrer" className="znaczek shrink-0 bg-blekit text-glowny no-underline" aria-label={`Film: ${pelnaNazwa(c)}`}>
                  ▶ Film
                </a>
              ) : (
                !c.animation_path && <span className="znaczek shrink-0 bg-ostrzezenie-tlo text-ostrzezenie">bez filmu</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {ogladane && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 sm:p-6" onClick={() => setPodglad(null)}>
          <div className="min-h-full w-full max-w-5xl bg-panel p-4 shadow-2xl sm:min-h-0 sm:rounded-lg sm:p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={pelnaNazwa(ogladane)}>
            <KartaCwiczenia
              key={ogladane.id}
              cwiczenie={ogladane}
              latwiejsze={cwiczenia.find((c) => c.id === ogladane.easier_exercise_id)}
              trudniejsze={cwiczenia.find((c) => c.id === ogladane.harder_exercise_id)}
              otworz={setPodglad}
              przyciski={
                <>
                  <button type="button" className="przycisk" onClick={() => edytuj(ogladane)}>
                    Edytuj
                  </button>
                  <button type="button" className="przycisk-jasny" onClick={() => setPodglad(null)}>
                    Zamknij
                  </button>
                </>
              }
            />
          </div>
        </div>
      )}

      {edycja && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
          <div className="h-full w-full max-w-xl overflow-y-auto bg-panel p-4 shadow-2xl sm:p-5" role="dialog" aria-modal="true" aria-label={edycja.id ? "Edycja ćwiczenia" : "Nowe ćwiczenie"}>
            <EdytorCwiczenia
              key={edycja.id ?? "nowe"}
              poczatek={edycja}
              cwiczenia={cwiczenia}
              partie={unikalne([...PODPOWIEDZI_PARTII, ...partie])}
              sprzety={unikalne([...PODPOWIEDZI_SPRZETU, ...sprzety])}
              miesnie={unikalne([...PODPOWIEDZI_MIESNI, ...cwiczenia.flatMap((c) => [...(c.primary_muscles ?? []), ...(c.secondary_muscles ?? [])])])}
              mozeUsuwac={mozeUsuwac}
              zamknij={() => setEdycja(null)}
              gotowe={(w) => {
                setStan(w);
                setEdycja(null);
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}

function Filtr({ nazwa, wartosc, zmien, opcje }: { nazwa: string; wartosc: string; zmien: (v: string) => void; opcje: [string, string][] }) {
  return (
    <select className="pole w-auto max-w-48" value={wartosc} onChange={(e) => zmien(e.target.value)} aria-label={nazwa}>
      <option value="">{nazwa}: wszystkie</option>
      {opcje.map(([kod, etykieta]) => (
        <option key={kod} value={kod}>
          {etykieta}
        </option>
      ))}
    </select>
  );
}
