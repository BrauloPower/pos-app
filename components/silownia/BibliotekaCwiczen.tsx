"use client";

import { useMemo, useState, useTransition } from "react";
import { archiwizujCwiczenie, usunCwiczenie, zapiszCwiczenie } from "@/app/cwiczenia/actions";
import { Komunikat } from "@/components/Komunikat";
import { GRUPY_PROGRESJI, linkFilmu, pelnaNazwa, PODPOWIEDZI_PARTII, PODPOWIEDZI_SPRZETU, uprosc, type Cwiczenie, type DaneCwiczenia } from "@/lib/silownia/cwiczenia";

type Wynik = { ok?: string; blad?: string };

const unikalne = (t: (string | null)[]) => [...new Set(t.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, "pl"));

const PUSTE: DaneCwiczenia = { name: "", name_pl: "", video_url: "", muscle_group: "", equipment: "", technique: "", progression_group: "brak", easier_exercise_id: "", harder_exercise_id: "" };

export function BibliotekaCwiczen({ cwiczenia, mozeUsuwac }: { cwiczenia: Cwiczenie[]; mozeUsuwac: boolean }) {
  const [edycja, setEdycja] = useState<DaneCwiczenia | null>(null);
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
      (!bezFilmu || !c.video_url)
  );
  const filtry = !!(q || partia || sprzet || progresja || bezFilmu);

  const otworz = (c: Cwiczenie) =>
    setEdycja({
      id: c.id,
      name: c.name,
      name_pl: c.name_pl ?? "",
      video_url: c.video_url ?? "",
      muscle_group: c.muscle_group ?? "",
      equipment: c.equipment ?? "",
      technique: c.technique ?? "",
      progression_group: c.progression_group,
      easier_exercise_id: c.easier_exercise_id ?? "",
      harder_exercise_id: c.harder_exercise_id ?? "",
    });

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
              <button type="button" className="flex min-w-0 flex-1 flex-col gap-0.5 text-left" onClick={() => otworz(c)}>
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
              {c.video_url ? (
                <a href={c.video_url} target="_blank" rel="noopener noreferrer" className="znaczek shrink-0 bg-blekit text-glowny no-underline" aria-label={`Film: ${pelnaNazwa(c)}`}>
                  ▶ Film
                </a>
              ) : (
                <span className="znaczek shrink-0 bg-ostrzezenie-tlo text-ostrzezenie">bez filmu</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {edycja && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
          <div className="h-full w-full max-w-xl overflow-y-auto bg-panel p-4 shadow-2xl sm:p-5" role="dialog" aria-modal="true" aria-label={edycja.id ? "Edycja ćwiczenia" : "Nowe ćwiczenie"}>
            <Edytor
              key={edycja.id ?? "nowe"}
              poczatek={edycja}
              cwiczenia={cwiczenia}
              partie={unikalne([...PODPOWIEDZI_PARTII, ...partie])}
              sprzety={unikalne([...PODPOWIEDZI_SPRZETU, ...sprzety])}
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

function Edytor({
  poczatek,
  cwiczenia,
  partie,
  sprzety,
  mozeUsuwac,
  zamknij,
  gotowe,
}: {
  poczatek: DaneCwiczenia;
  cwiczenia: Cwiczenie[];
  partie: string[];
  sprzety: string[];
  mozeUsuwac: boolean;
  zamknij: () => void;
  gotowe: (w: Wynik) => void;
}) {
  const [d, setD] = useState(poczatek);
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  const ustaw = (pole: keyof DaneCwiczenia) => (e: { target: { value: string } }) => setD((x) => ({ ...x, [pole]: e.target.value }));
  const wykonaj = (f: () => Promise<Wynik>) =>
    start(async () => {
      setBlad("");
      try {
        const w = await f();
        if (w.blad) setBlad(w.blad);
        else gotowe(w);
      } catch {
        setBlad("Brak połączenia. Spróbuj ponownie.");
      }
    });

  const film = linkFilmu(d.video_url);
  const zArchiwum = !!cwiczenia.find((c) => c.id === d.id)?.archived_at;
  // do wyboru: ćwiczenia aktywne i to, które jest już wybrane (nawet z archiwum)
  const warianty = (wybrany: string) => cwiczenia.filter((c) => c.id !== d.id && (!c.archived_at || c.id === wybrany));

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        wykonaj(() => zapiszCwiczenie(d));
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="naglowek">{d.id ? "Edytuj ćwiczenie" : "Nowe ćwiczenie"}</h2>
        <button type="button" className="przycisk-jasny" onClick={zamknij}>
          Zamknij
        </button>
      </div>
      {zArchiwum && <Komunikat rodzaj="info">To ćwiczenie jest w archiwum. Nie pojawi się przy układaniu nowych programów.</Komunikat>}

      <Pole etykieta="Nazwa angielska">
        <input className="pole" value={d.name} onChange={ustaw("name")} maxLength={120} required autoFocus={!d.id} placeholder="np. Bulgarian Split Squat" />
      </Pole>
      <Pole etykieta="Polskie tłumaczenie" dopisek="Pokażemy je w nawiasie obok nazwy angielskiej.">
        <input className="pole" value={d.name_pl} onChange={ustaw("name_pl")} maxLength={120} placeholder="np. przysiad bułgarski" />
      </Pole>
      <Pole etykieta="Link do filmu (YouTube)" dopisek={film.blad} zle>
        <input className="pole" value={d.video_url} onChange={ustaw("video_url")} inputMode="url" placeholder="https://youtu.be/…" aria-invalid={!!film.blad} />
      </Pole>
      {film.url && (
        <a href={film.url} target="_blank" rel="noopener noreferrer" className="-mt-1 self-start text-sm font-semibold">
          ▶ Sprawdź film
        </a>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Pole etykieta="Partia">
          <input className="pole" value={d.muscle_group} onChange={ustaw("muscle_group")} maxLength={60} list="partie-cwiczen" placeholder="wybierz lub wpisz" />
        </Pole>
        <Pole etykieta="Sprzęt">
          <input className="pole" value={d.equipment} onChange={ustaw("equipment")} maxLength={60} list="sprzet-cwiczen" placeholder="wybierz lub wpisz" />
        </Pole>
      </div>
      <datalist id="partie-cwiczen">
        {partie.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="sprzet-cwiczen">
        {sprzety.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <Pole etykieta="Progresja" dopisek="Posłuży do podpowiedzi ciężaru, gdy dojdą programy siłowe.">
        <select className="pole" value={d.progression_group} onChange={ustaw("progression_group")}>
          {GRUPY_PROGRESJI.map((g) => (
            <option key={g.kod} value={g.kod}>
              {g.nazwa}
            </option>
          ))}
        </select>
      </Pole>
      <Pole etykieta="Technika">
        <textarea className="pole min-h-28" value={d.technique} onChange={ustaw("technique")} maxLength={2000} placeholder="Na co zwrócić uwagę" />
      </Pole>
      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            ["easier_exercise_id", "Łatwiejszy wariant"],
            ["harder_exercise_id", "Trudniejszy wariant"],
          ] as const
        ).map(([pole, etykieta]) => (
          <Pole key={pole} etykieta={etykieta}>
            <select className="pole" value={d[pole]} onChange={ustaw(pole)}>
              <option value="">– brak –</option>
              {warianty(d[pole]).map((c) => (
                <option key={c.id} value={c.id}>
                  {pelnaNazwa(c)}
                  {c.archived_at ? " (archiwum)" : ""}
                </option>
              ))}
            </select>
          </Pole>
        ))}
      </div>

      {blad && <Komunikat rodzaj="blad">{blad}</Komunikat>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="przycisk" disabled={trwa}>
          {trwa ? "Zapisuję…" : "Zapisz"}
        </button>
        {d.id && (
          <button type="button" className="przycisk-jasny" disabled={trwa} onClick={() => wykonaj(() => archiwizujCwiczenie(d.id!, !zArchiwum))}>
            {zArchiwum ? "Przywróć z archiwum" : "Do archiwum"}
          </button>
        )}
        {d.id && mozeUsuwac && (
          <button
            type="button"
            className="ml-auto text-sm font-bold text-ostrzezenie"
            disabled={trwa}
            onClick={() => confirm(`Usunąć „${poczatek.name}” na stałe? Tego nie da się cofnąć.`) && wykonaj(() => usunCwiczenie(d.id!))}
          >
            Usuń na stałe
          </button>
        )}
      </div>
    </form>
  );
}

function Pole({ etykieta, dopisek, zle = false, children }: { etykieta: string; dopisek?: string; zle?: boolean; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="etykieta font-semibold">{etykieta}</span>
      {children}
      {dopisek && <span className={`text-[12px] ${zle ? "font-semibold text-ostrzezenie" : "text-szary"}`}>{dopisek}</span>}
    </label>
  );
}
