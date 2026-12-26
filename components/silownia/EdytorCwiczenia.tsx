"use client";

import { useState, useTransition } from "react";
import { archiwizujCwiczenie, linkDoFilmu, ustawFilm, usunCwiczenie, zapiszCwiczenie } from "@/app/cwiczenia/actions";
import { Komunikat } from "@/components/Komunikat";
import { GRUPY_PROGRESJI, linkFilmu, listaMiesni, MAKS_FILM, pelnaNazwa, TYPY_FILMU, type Cwiczenie, type DaneCwiczenia } from "@/lib/silownia/cwiczenia";
import { createClient } from "@/lib/supabase/client";
import { Film3D } from "./KartaCwiczenia";

type Wynik = { ok?: string; blad?: string };

export function EdytorCwiczenia({
  poczatek,
  cwiczenia,
  partie,
  sprzety,
  miesnie,
  mozeUsuwac,
  zamknij,
  gotowe,
}: {
  poczatek: DaneCwiczenia;
  cwiczenia: Cwiczenie[];
  partie: string[];
  sprzety: string[];
  miesnie: string[];
  mozeUsuwac: boolean;
  zamknij: () => void;
  gotowe: (w: Wynik) => void;
}) {
  const [d, setD] = useState(poczatek);
  const [blad, setBlad] = useState("");
  const [plik, setPlik] = useState<File | null>(null);
  const [etap, setEtap] = useState("");
  const [trwa, start] = useTransition();
  const ustaw = (pole: Exclude<keyof DaneCwiczenia, "primary_muscles" | "secondary_muscles">) => (e: { target: { value: string } }) => setD((x) => ({ ...x, [pole]: e.target.value }));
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
      setEtap("");
    });

  /** Najpierw dane, potem film. Gdy film się nie wgra, ćwiczenie zostaje zapisane i można ponowić. */
  const zapisz = async (): Promise<Wynik> => {
    setEtap("Zapisuję…");
    const w = await zapiszCwiczenie(d);
    if (w.blad || !w.id || !plik) return w;
    if (!d.id) setD((x) => ({ ...x, id: w.id }));
    setEtap("Wgrywam film…");
    const nieudany = (powod?: string) => ({ blad: `Ćwiczenie jest zapisane, ale film się nie wgrał. ${powod ?? "Spróbuj ponownie."}` });
    const link = await linkDoFilmu(w.id, plik.type, plik.size);
    if (!link.path || !link.token) return nieudany(link.blad);
    const { error } = await createClient().storage.from("cwiczenia").uploadToSignedUrl(link.path, link.token, plik, { contentType: plik.type });
    if (error) return nieudany();
    const f = await ustawFilm(w.id, link.path);
    return f.blad ? nieudany(f.blad) : { ok: `${w.ok} Film dodany.` };
  };

  const film = linkFilmu(d.video_url);
  const zapisane = cwiczenia.find((c) => c.id === d.id);
  const zArchiwum = !!zapisane?.archived_at;
  // do wyboru: ćwiczenia aktywne i to, które jest już wybrane (nawet z archiwum)
  const warianty = (wybrany: string) => cwiczenia.filter((c) => c.id !== d.id && (!c.archived_at || c.id === wybrany));

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        wykonaj(zapisz);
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
      <div className="flex flex-col gap-2">
        <span className="etykieta font-semibold">Film 3D</span>
        {zapisane?.animation_path && !plik && <Film3D cwiczenie={zapisane} />}
        <div className="flex flex-wrap items-center gap-2">
          <label className="przycisk-jasny cursor-pointer focus-within:ring-2 focus-within:ring-akcent">
            {plik || zapisane?.animation_path ? "Wybierz inny plik" : "Wybierz plik"}
            <input
              type="file"
              className="sr-only"
              accept={Object.keys(TYPY_FILMU).join(",")}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                e.target.value = "";
                if (!f) return;
                const zly = !TYPY_FILMU[f.type] ? "Wybierz film w formacie MP4 lub WebM." : f.size > MAKS_FILM ? "Film jest za duży (maks. 30 MB)." : "";
                setBlad(zly);
                if (!zly) setPlik(f);
              }}
            />
          </label>
          {plik && (
            <span className="text-sm">
              {plik.name} – wgra się po kliknięciu „Zapisz”{" "}
              <button type="button" className="font-bold text-ostrzezenie" onClick={() => setPlik(null)}>
                anuluj
              </button>
            </span>
          )}
          {zapisane?.animation_path && !plik && (
            <button type="button" className="text-sm font-bold text-ostrzezenie" disabled={trwa} onClick={() => confirm("Usunąć film 3D z tego ćwiczenia?") && wykonaj(() => ustawFilm(zapisane.id, null))}>
              Usuń film
            </button>
          )}
        </div>
        <span className="text-[12px] text-szary">MP4 lub WebM, do 30 MB. Wgrywaj tylko filmy, do których masz licencję.</span>
      </div>
      <Pole etykieta="Źródło filmu 3D" dopisek="Autor i licencja, drobnym drukiem pod filmem. Zostaw puste, jeśli licencja tego nie wymaga.">
        <input className="pole" value={d.animation_credit} onChange={ustaw("animation_credit")} maxLength={400} />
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
      <PoleMiesni etykieta="Mięśnie główne" wartosc={d.primary_muscles} zmien={(m) => setD((x) => ({ ...x, primary_muscles: m }))} />
      <PoleMiesni etykieta="Mięśnie pomocnicze" wartosc={d.secondary_muscles} zmien={(m) => setD((x) => ({ ...x, secondary_muscles: m }))} />
      <datalist id="miesnie-cwiczen">
        {miesnie.map((m) => (
          <option key={m} value={m} />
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
        <textarea className="pole min-h-28" value={d.technique} onChange={ustaw("technique")} maxLength={2000} placeholder="Jak wykonać ćwiczenie, krok po kroku" />
      </Pole>
      <Pole etykieta="Typowe błędy">
        <textarea className="pole min-h-20" value={d.mistakes} onChange={ustaw("mistakes")} maxLength={2000} placeholder="np. kolano ucieka do środka" />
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
          {trwa ? etap || "Zapisuję…" : "Zapisz"}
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

function PoleMiesni({ etykieta, wartosc, zmien }: { etykieta: string; wartosc: string[]; zmien: (m: string[]) => void }) {
  const [nowy, setNowy] = useState("");
  const dodaj = () => {
    if (nowy.trim()) zmien(listaMiesni([...wartosc, ...nowy.split(",")]));
    setNowy("");
  };
  return (
    <div className="flex flex-col gap-1.5">
      <Pole etykieta={etykieta}>
        <span className="flex gap-2">
          <input
            className="pole"
            value={nowy}
            list="miesnie-cwiczen"
            maxLength={200}
            placeholder="wybierz lub wpisz"
            onChange={(e) => setNowy(e.target.value)}
            onBlur={dodaj}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              dodaj();
            }}
          />
          <button type="button" className="przycisk-jasny" onClick={dodaj}>
            Dodaj
          </button>
        </span>
      </Pole>
      {wartosc.length > 0 && (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {wartosc.map((m) => (
            <li key={m} className="znaczek gap-1.5 bg-tlo">
              {m}
              <button type="button" className="font-bold text-ostrzezenie" onClick={() => zmien(wartosc.filter((x) => x !== m))} aria-label={`Usuń: ${m}`}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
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
