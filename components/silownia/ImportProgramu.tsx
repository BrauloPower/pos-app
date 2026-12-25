"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { daneDoImportu, importujProgram, type CwiczenieDoImportu } from "@/app/silownia/actions";
import { Komunikat } from "@/components/Komunikat";
import { BladPliku, czytajXlsx } from "@/lib/plan/xlsx";
import { pelnaNazwa } from "@/lib/silownia/cwiczenia";
import { czytajCykl, takaSamaRozgrzewka, zIdentyfikatorami, znajdzOsobe, type CwiczenieZPliku, type CyklZPliku } from "@/lib/silownia/import";
import { etykiety, JEDNOSTKI, MAKS_TYGODNI, porzadkujTempo, zFormularza, type BladPola, type PozycjaForm, type ProgramForm, type Rozgrzewka } from "@/lib/silownia/programy";
import type { Osoba } from "./Maksima";
import { Okno } from "./Okno";

type Biblioteka = { cwiczenia: CwiczenieDoImportu[]; rozgrzewki: Rozgrzewka[] };
type Wybor = CwiczenieZPliku & { name: string; name_pl: string };
const MALE = "pole px-1.5 py-1 text-center aria-invalid:border-ostrzezenie aria-invalid:bg-ostrzezenie-tlo";
const PROBNE = "00000000-0000-4000-8000-000000000000";

/** YouTube zwraca zastępczą miniaturę (120 px), gdy filmu już nie ma. */
const filmDziala = (url: string) =>
  new Promise<boolean>((gotowe) => {
    const id = /[?&]v=([\w-]{11})/.exec(url)?.[1];
    if (!id) return gotowe(true);
    const obraz = new Image();
    const limit = setTimeout(() => gotowe(true), 4000);
    obraz.onload = () => (clearTimeout(limit), gotowe(obraz.naturalWidth > 120));
    obraz.onerror = () => (clearTimeout(limit), gotowe(true));
    obraz.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  });

/** Wgrywa cykl z Excela: najpierw podgląd z poprawkami, zapis dopiero po zatwierdzeniu. */
export function ImportProgramu({ zawodnicy, dla, zamknij, gotowe }: { zawodnicy: Osoba[]; dla: string; zamknij: () => void; gotowe: (id: string) => void }) {
  const [podglad, setPodglad] = useState<{ cykl: CyklZPliku; bib: Biblioteka; nr: number } | null>(null);
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();

  const wczytaj = (plik: File) =>
    start(async () => {
      setBlad("");
      try {
        const [bib, arkusze] = await Promise.all([daneDoImportu(), plik.arrayBuffer().then((b) => czytajXlsx(b, true))]);
        if (!bib) return setBlad("Nie udało się wczytać biblioteki ćwiczeń. Odśwież stronę i spróbuj ponownie.");
        setPodglad({ cykl: czytajCykl(arkusze, bib.cwiczenia), bib, nr: Date.now() });
      } catch (e) {
        setBlad(e instanceof BladPliku ? e.message : "Nie udało się odczytać pliku. Zapisz go w Excelu jako .xlsx i spróbuj ponownie.");
      }
    });

  return (
    <Okno tytul="Wgraj cykl z Excela" zamknij={() => (!podglad || confirm("Zamknąć bez zapisywania programu?")) && zamknij()} szerokosc={podglad ? "max-w-6xl" : "max-w-xl"}>
      {podglad ? (
        <Podglad key={podglad.nr} cykl={podglad.cykl} bib={podglad.bib} zawodnicy={zawodnicy} dla={dla} inny={() => setPodglad(null)} gotowe={gotowe} />
      ) : (
        <>
          <p className="m-0 text-sm text-szary">
            Wgraj plik zbudowany jak plan trenera motorycznego: arkusz „Trening” z blokami „Trening A”, „Trening B”… i arkusz „Rozgrzewka”. Najpierw zobaczysz podgląd. Nic się nie zapisze, dopóki go nie zatwierdzisz.
          </p>
          <label className="flex flex-col gap-1 text-[13px] text-szary">
            Plik Excel (.xlsx)
            <input
              type="file"
              className="pole py-1.5"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={trwa}
              onChange={(e) => {
                const plik = e.target.files?.[0];
                e.target.value = "";
                if (plik) wczytaj(plik);
              }}
            />
          </label>
          <p className="m-0 text-[13px] text-szary">Plik z Arkuszy Google pobierz najpierw jako Microsoft Excel (Plik → Pobierz).</p>
          {trwa && <p className="m-0 text-sm text-szary">Czytam plik…</p>}
          {blad && <Komunikat rodzaj="blad">{blad}</Komunikat>}
        </>
      )}
    </Okno>
  );
}

function Podglad({ cykl, bib, zawodnicy, dla, inny, gotowe }: { cykl: CyklZPliku; bib: Biblioteka; zawodnicy: Osoba[]; dla: string; inny: () => void; gotowe: (id: string) => void }) {
  const zPliku = useMemo(() => znajdzOsobe(cykl.osoba, zawodnicy), [cykl, zawodnicy]);
  const taSama = useMemo(() => takaSamaRozgrzewka(cykl.rozgrzewka, cykl.cwiczenia, bib.rozgrzewki), [cykl, bib]);
  const [f, setF] = useState<ProgramForm>(() => ({ ...cykl.form, athlete_id: zPliku?.id ?? (dla || null) }));
  const [cwiczenia, setCwiczenia] = useState<Wybor[]>(() => cykl.cwiczenia.map((c) => ({ ...c, name: c.nazwa, name_pl: "" })));
  const [rozgrzewka, setRozgrzewka] = useState(!cykl.rozgrzewka.length ? "" : (taSama?.id ?? "nowa"));
  const [nazwaRozgrzewki, setNazwaRozgrzewki] = useState(`Rozgrzewka – ${cykl.form.name}`.slice(0, 120));
  const [martwe, setMartwe] = useState<Set<string>>(new Set());
  const [bledy, setBledy] = useState<BladPola[]>([]);
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();

  const zBiblioteki = useMemo(() => new Map(bib.cwiczenia.map((c) => [c.id, c])), [bib]);
  const wybrane = new Map(cwiczenia.map((c) => [c.klucz, c]));
  /** Film z pliku trafi do biblioteki przy nowym ćwiczeniu albo tam, gdzie go brakuje. */
  const dodaFilm = (c: Wybor) => !!c.film && !martwe.has(c.film) && !(c.id && zBiblioteki.get(c.id)?.video_url);

  useEffect(() => {
    let aktualne = true;
    const filmy = [...new Set(cykl.cwiczenia.filter((c) => c.film && !(c.id && zBiblioteki.get(c.id)?.video_url)).map((c) => c.film!))];
    Promise.all(filmy.map(async (u) => ((await filmDziala(u)) ? null : u))).then((l) => aktualne && setMartwe(new Set(l.filter((x): x is string => !!x))));
    return () => {
      aktualne = false;
    };
  }, [cykl, zBiblioteki]);

  const wiersz = (k: string, z: Partial<PozycjaForm>) => setF((x) => ({ ...x, sesje: x.sesje.map((s) => ({ ...s, pozycje: s.pozycje.map((w) => (w.klucz === k ? { ...w, ...z } : w)) })) }));
  const zmienCwiczenie = (k: string, z: Partial<Wybor>) => setCwiczenia((l) => l.map((c) => (c.klucz === k ? { ...c, ...z } : c)));
  const nazwa = (k: string) => {
    const c = wybrane.get(k);
    return !c ? "?" : c.id ? pelnaNazwa(zBiblioteki.get(c.id) ?? { name: c.nazwa }) : pelnaNazwa({ name: c.name.trim() || "nazwij to ćwiczenie", name_pl: c.name_pl.trim() || null });
  };
  const zle = new Map(bledy.map((b) => [`${b.wiersz ?? ""}:${b.pole}`, b.tekst]));
  const oznacz = (k: string, pole: string) => (zle.has(`${k}:${pole}`) ? { "aria-invalid": true as const, title: zle.get(`${k}:${pole}`) } : {});

  const doDecyzji = cwiczenia.filter((c) => c.jak !== "nazwa");
  const nowych = cwiczenia.filter((c) => !c.id).length;
  const wierszy = f.sesje.reduce((s, x) => s + x.pozycje.length, 0);
  const tygodnie = [...new Set(f.sesje.flatMap((s) => s.pozycje.flatMap((w) => Object.entries(w.cele).filter(([, c]) => c.ciezar || c.rpe || c.serie).map(([t]) => Number(t)))))].sort((a, b) => a - b);

  const zapisz = () => {
    const bezNazwy = cwiczenia.find((c) => !c.id && !c.name.trim());
    if (bezNazwy) return setBlad(`Wpisz nazwę nowego ćwiczenia (w pliku: „${bezNazwy.nazwa}”).`);
    const w = zFormularza(zIdentyfikatorami(f, (k) => wybrane.get(k)?.id ?? PROBNE));
    setBledy(w.bledy);
    if (w.bledy.length) return setBlad(w.bledy[0].tekst + (w.bledy.length > 1 ? ` Do poprawy jest jeszcze: ${w.bledy.length - 1}.` : ""));
    if (rozgrzewka === "nowa" && !nazwaRozgrzewki.trim()) return setBlad("Wpisz nazwę rozgrzewki.");
    setBlad("");
    // ćwiczenia z samej rozgrzewki dodajemy tylko wtedy, gdy rozgrzewka jest zapisywana
    const uzyte = new Set([...f.sesje.flatMap((s) => s.pozycje.map((p) => p.exercise_id)), ...(rozgrzewka === "nowa" ? cykl.rozgrzewka.map((p) => p.klucz) : [])]);
    start(async () => {
      try {
        const wynik = await importujProgram({
          form: f,
          cwiczenia: cwiczenia.filter((c) => uzyte.has(c.klucz)).map((c) => ({ klucz: c.klucz, id: c.id, name: c.name, name_pl: c.name_pl, video_url: dodaFilm(c) ? c.film! : "" })),
          rozgrzewka: rozgrzewka === "nowa" ? { name: nazwaRozgrzewki, pozycje: cykl.rozgrzewka } : rozgrzewka ? { id: rozgrzewka } : null,
        });
        if (wynik.bledy) setBledy(wynik.bledy);
        if (wynik.blad || !wynik.id) setBlad(wynik.blad ?? "Nie udało się zapisać programu.");
        else gotowe(wynik.id);
      } catch {
        setBlad("Brak połączenia. Sprawdź listę programów, zanim spróbujesz ponownie.");
      }
    });
  };

  return (
    <fieldset disabled={trwa} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
      <div className="grid gap-2 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.3fr)_6rem]">
        <label className="flex flex-col gap-1 text-[12px] text-szary">
          Nazwa programu
          <input className="pole font-bold" value={f.name} maxLength={120} onChange={(e) => setF({ ...f, name: e.target.value })} {...oznacz("", "name")} />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-szary">
          Dla kogo
          <select className="pole" value={f.athlete_id ?? ""} onChange={(e) => setF({ ...f, athlete_id: e.target.value || null })}>
            <option value="">szablon (przypiszesz go później)</option>
            {zawodnicy.map((z) => (
              <option key={z.id} value={z.id}>
                {z.nazwa}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-szary">
          Cel (widzi go zawodnik)
          <input className="pole" value={f.goal} maxLength={500} onChange={(e) => setF({ ...f, goal: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-szary">
          Tygodnie
          <input className="pole" type="number" min={1} max={MAKS_TYGODNI} value={f.tygodni} onChange={(e) => setF({ ...f, tygodni: Math.max(1, Math.min(MAKS_TYGODNI, Math.round(Number(e.target.value)) || 1)) })} />
        </label>
      </div>
      <p className="m-0 text-sm">
        <b>
          Sesje: {f.sesje.length} · wiersze: {wierszy} · nowe ćwiczenia: {nowych}
        </b>
        {cykl.osoba && f.athlete_id !== (zPliku?.id ?? "") && (
          <span className="text-szary"> · plik jest podpisany: {cykl.osoba}{zPliku ? "" : " (nie ma takiej osoby na Twojej liście)"}</span>
        )}
      </p>

      {cykl.sprawdz.length > 0 && (
        <section className="flex flex-col gap-1.5 rounded-md bg-ostrzezenie-tlo p-3" aria-label="Do sprawdzenia">
          <h3 className="m-0 text-sm font-bold text-ostrzezenie">Do sprawdzenia ({cykl.sprawdz.length})</h3>
          <ul className="m-0 flex flex-col gap-1 pl-4 text-[13px]">
            {cykl.sprawdz.map((x, i) => (
              <li key={i}>{x.tekst}</li>
            ))}
          </ul>
        </section>
      )}

      {doDecyzji.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Ćwiczenia do potwierdzenia">
          <h3 className="m-0 text-sm font-bold">Ćwiczenia do potwierdzenia ({doDecyzji.length})</h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {doDecyzji.map((c) => (
              <li key={c.klucz} className="flex flex-col gap-2 rounded-md border border-ramka p-2.5">
                <div className="flex flex-wrap items-center gap-2 text-[13px]">
                  <span>
                    W pliku: <b>{c.nazwa}</b>
                  </span>
                  <select className="pole ml-auto w-full py-1.5 sm:w-96" aria-label={`Ćwiczenie: ${c.nazwa}`} value={c.id ?? ""} onChange={(e) => zmienCwiczenie(c.klucz, { id: e.target.value || null })}>
                    <option value="">+ dodaj jako nowe ćwiczenie</option>
                    {bib.cwiczenia.map((b) => (
                      <option key={b.id} value={b.id}>
                        {pelnaNazwa(b)}
                        {b.archived_at ? " – z archiwum" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                {c.id ? (
                  c.jak === "film" && c.id === cykl.cwiczenia.find((x) => x.klucz === c.klucz)?.id && <span className="text-[12px] text-szary">Rozpoznane po tym samym filmie. Jeśli to inne ćwiczenie, wybierz je z listy.</span>
                ) : (
                  <div className="grid items-end gap-2 md:grid-cols-[1fr_1fr_auto]">
                    <label className="flex flex-col gap-1 text-[12px] text-szary">
                      Nazwa angielska
                      <input className="pole py-1.5" value={c.name} maxLength={120} onChange={(e) => zmienCwiczenie(c.klucz, { name: e.target.value })} />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] text-szary">
                      Polskie tłumaczenie (opcjonalnie)
                      <input className="pole py-1.5" value={c.name_pl} maxLength={120} onChange={(e) => zmienCwiczenie(c.klucz, { name_pl: e.target.value })} />
                    </label>
                    <span className="pb-2 text-[13px]">
                      {!c.film ? (
                        <span className="text-ostrzezenie">bez filmu</span>
                      ) : martwe.has(c.film) ? (
                        <span className="text-ostrzezenie">film z pliku już nie działa</span>
                      ) : (
                        <a href={c.film} target="_blank" rel="noreferrer">
                          ▶ Film
                        </a>
                      )}
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {f.sesje.map((s) => {
        const nry = etykiety(s.pozycje.map((w) => w.grupa));
        return (
          <section key={s.klucz} className="flex min-w-0 flex-col gap-1.5" aria-label={`Sesja ${s.label}`}>
            <h3 className="m-0 text-sm font-bold">Trening {s.label}</h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="text-left text-[12px] text-szary">
                    {["#", "Ćwiczenie", "Serie", "Powtórzenia", "Tempo", "Przerwa (s)", ...tygodnie.map((t) => `Tydz. ${t}`), "Uwaga"].map((n) => (
                      <th key={n} className="px-1 py-1 font-medium whitespace-nowrap">
                        {n}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.pozycje.map((w, i) => {
                    const c = wybrane.get(w.exercise_id);
                    return (
                      <tr key={w.klucz} className="border-t border-linia align-top">
                        <td className="px-1 py-2 text-szary">{nry[i]}</td>
                        <td className="min-w-52 px-1 py-2">
                          <b className="font-semibold">{nazwa(w.exercise_id)}</b>
                          {c && !c.id && <span className="znaczek ml-1.5 bg-blekit text-glowny">nowe</span>}
                          {c && !dodaFilm(c) && !(c.id && zBiblioteki.get(c.id)?.video_url) && <span className="znaczek ml-1.5 bg-ostrzezenie-tlo text-ostrzezenie">bez filmu</span>}
                        </td>
                        <td className="px-1 py-1">
                          <input className={`${MALE} w-12`} inputMode="numeric" aria-label={`Serie: ${nry[i]}`} value={w.serie} onChange={(e) => wiersz(w.klucz, { serie: e.target.value })} {...oznacz(w.klucz, "serie")} />
                        </td>
                        <td className="px-1 py-1 whitespace-nowrap">
                          <input className={`${MALE} w-16`} aria-label={`Powtórzenia: ${nry[i]}`} value={w.powt} onChange={(e) => wiersz(w.klucz, { powt: e.target.value })} {...oznacz(w.klucz, "powt")} />
                          <span className="ml-1.5 text-[12px] text-szary">{[w.unit !== "reps" && JEDNOSTKI.find((j) => j.kod === w.unit)?.skrot, w.per_side && "na stronę"].filter(Boolean).join(" ")}</span>
                        </td>
                        <td className="px-1 py-1">
                          <input className={`${MALE} w-16`} aria-label={`Tempo: ${nry[i]}`} maxLength={4} value={w.tempo} onChange={(e) => wiersz(w.klucz, { tempo: porzadkujTempo(e.target.value) })} {...oznacz(w.klucz, "tempo")} />
                        </td>
                        <td className="px-1 py-1">
                          <input className={`${MALE} w-20`} aria-label={`Przerwa: ${nry[i]}`} value={w.przerwa} onChange={(e) => wiersz(w.klucz, { przerwa: e.target.value })} {...oznacz(w.klucz, "przerwa")} />
                        </td>
                        {tygodnie.map((t) => {
                          const cel = w.cele[t];
                          return (
                            <td key={t} className="px-1 py-2 whitespace-nowrap">
                              {cel ? [cel.serie, cel.ciezar && `${cel.ciezar}${w.load_unit === "procent" ? "%" : " kg"}`, cel.rpe && `RPE ${cel.rpe}`].filter(Boolean).join(" · ") : ""}
                            </td>
                          );
                        })}
                        <td className="min-w-56 px-1 py-2 text-szary">{w.uwaga}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      {cykl.rozgrzewka.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Rozgrzewka z pliku">
          <h3 className="m-0 text-sm font-bold">Rozgrzewka</h3>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="flex flex-col gap-1 text-[12px] text-szary">
              Przy każdej sesji
              <select className="pole" value={rozgrzewka} onChange={(e) => setRozgrzewka(e.target.value)}>
                <option value="nowa">nowy zestaw z tego pliku ({cykl.rozgrzewka.length})</option>
                {bib.rozgrzewki.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
                <option value="">bez rozgrzewki</option>
              </select>
            </label>
            {rozgrzewka === "nowa" && (
              <label className="flex flex-col gap-1 text-[12px] text-szary">
                Nazwa zestawu
                <input className="pole" value={nazwaRozgrzewki} maxLength={120} onChange={(e) => setNazwaRozgrzewki(e.target.value)} />
              </label>
            )}
          </div>
          {taSama && rozgrzewka === taSama.id && <p className="m-0 text-[13px] text-szary">Ten zestaw ma już wszystkie ćwiczenia z pliku w tych samych ilościach, więc nie tworzę drugiego.</p>}
          {rozgrzewka === "nowa" && (
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
              {cykl.rozgrzewka.map((p, i) => (
                <li key={i} className="border-t border-linia py-1">
                  <b className="font-semibold">{nazwa(p.klucz)}</b> {p.quantity}
                  {p.tempo && ` · tempo ${p.tempo}`}
                  {p.note && <span className="text-szary"> · {p.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <details>
        <summary className="cursor-pointer text-sm font-bold">Uwagi do programu{f.notes ? "" : " (brak)"}</summary>
        <textarea className="pole mt-2 min-h-40 w-full text-[13px]" aria-label="Uwagi do programu" value={f.notes} maxLength={4000} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </details>

      <div className="sticky bottom-0 flex flex-col gap-2 border-t border-linia bg-panel py-3 sm:-bottom-6">
        {blad && <Komunikat rodzaj="blad">{blad}</Komunikat>}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="przycisk" onClick={zapisz}>
            {trwa ? "Zapisuję…" : f.athlete_id ? "Zapisz jako szkic" : "Zapisz jako szablon"}
          </button>
          <button type="button" className="przycisk-jasny" onClick={inny}>
            Inny plik
          </button>
          <span className="text-[13px] text-szary">Zawodnik zobaczy program dopiero po przypisaniu. Czas i TSS sesji (60 min, 40 TSS) zmienisz w edytorze.</span>
        </div>
      </div>
    </fieldset>
  );
}
