"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { dataPL } from "@/lib/daty";
import { pelnaNazwa, type Cwiczenie } from "@/lib/silownia/cwiczenia";
import type { DaneOceny } from "@/lib/silownia/ocena";
import { liczba } from "@/lib/silownia/programy";
import {
  adresTreningu, bloki, cwiczenieTeraz, czytajSerie, dopiszSerie, doWyslania, ileCzeka, ileSerii, MAKS_SERII, moznaUsunac, nastepnaSeria, opisTempa, planSerii, podpowiedzCiezaru, podsumowanie, poleSerii, przerwaPo, pustyWpis, stanTreningu, szczegolyPlanu, tekstWyniku,
  type PaczkaTreningu, type PoleSerii, type PozycjaTreningu, type StanTreningu, type WpisTelefonu,
} from "@/lib/silownia/trening";
import { KartaCwiczenia } from "./KartaCwiczenia";
import { LicznikPrzerwy, przygotujDzwiek, type Przerwa } from "./LicznikPrzerwy";
import { OcenaSesji } from "./OcenaSesji";
import { Okno } from "./Okno";
import { czytajWpis, kluczWpisu, otworzWpis, useWpis, useWysylka, wyslijWpisy, zapamietajPlan, zapiszWpis, zapomnijPlan } from "./schowekTreningu";

const JEDNOSTKA = { reps: "powt.", seconds: "sekundy", meters: "metry" } as const;
const idSerii = (pozycja: string, i: number) => `seria-${pozycja}-${i}`;

/**
 * `bezSieci` = ekran otwarty z pamięci telefonu, bez serwera. Ocena jest poza `paczka`,
 * bo paczkę zapamiętuje telefon, a danych o zdrowiu tam nie zostawiamy.
 */
export function TreningSilowy({ paczka: p, ocena = null, bezSieci = false }: { paczka: PaczkaTreningu; ocena?: DaneOceny | null; bezSieci?: boolean }) {
  const router = useRouter();
  const klucz = kluczWpisu(p.zawodnik, p.sesja, p.tydzien);
  const wpis = useWpis(klucz);
  const wysylka = useWysylka();
  // to, co zawodnik wpisuje, zanim zaznaczy serię
  const [robocze, setRobocze] = useState<Record<string, PoleSerii[]>>({});
  const [wybor, setWybor] = useState<Record<string, string>>({});
  const [dodane, setDodane] = useState<Record<string, number>>({});
  const [zle, setZle] = useState<string | null>(null);
  const [przerwa, setPrzerwa] = useState<Przerwa | null>(null);
  const [film, setFilm] = useState<string | null>(null);
  const [pytaj, setPytaj] = useState(false);
  const [poprawki, setPoprawki] = useState(false);

  const cwiczenia = useMemo(() => new Map(p.cwiczenia.map((c) => [c.id, c])), [p]);
  const s = useMemo<StanTreningu>(() => {
    const x = stanTreningu(p, wpis);
    for (const [id, pola] of Object.entries(robocze)) {
      const l = [...(x.serie[id] ?? [])];
      pola.forEach((pole, i) => {
        while (l.length <= i) l.push({});
        l[i] = { ...l[i], ...pole };
      });
      x.serie[id] = l;
    }
    x.wariant = { ...x.wariant, ...wybor };
    for (const [id, n] of Object.entries(dodane)) x.dodatkowe[id] = Math.max(x.dodatkowe[id] ?? 0, n);
    return x;
  }, [p, wpis, robocze, wybor, dodane]);

  const zamkniety = p.wpis?.otwarty === false || !!wpis?.zamkniety;
  const tylkoOdczyt = zamkniety || (s.zakonczony && !poprawki);
  const suma = podsumowanie(s, p.pozycje);
  const nast = nastepnaSeria(s, p.pozycje);
  const czeka = ileCzeka(wpis);

  useEffect(() => otworzWpis(klucz), [klucz]);
  const niewyslane = !!doWyslania(wpis ?? pustyWpis(""));
  const skonczony = zamkniety || (s.zakonczony && !niewyslane);
  useEffect(() => {
    if (skonczony) zapomnijPlan();
    else if (!bezSieci) zapamietajPlan(p);
  }, [skonczony, bezSieci, p]);
  // strona zawiera już wszystko, co wpisano w telefonie – kopia nie jest potrzebna
  useEffect(() => {
    const w = czytajWpis(klucz);
    if (w && moznaUsunac(w) && w.zakonczony!.wyslano! < p.wczytano && Object.values(w.serie).every((x) => x.wyslano! < p.wczytano)) zapiszWpis(klucz, null);
  }, [klucz, p.wczytano]);

  // trening dotarł na serwer dopiero po powrocie sieci: odśwież, żeby zapytać o ocenę
  const odswiezony = useRef(false);
  const bezOceny = skonczony && !ocena && !bezSieci;
  useEffect(() => {
    if (!bezOceny || odswiezony.current) return;
    odswiezony.current = true;
    router.refresh();
  }, [bezOceny, router]);

  const zmienWpis = useCallback(
    (f: (w: WpisTelefonu) => WpisTelefonu, wyslij = true) => {
      zapiszWpis(klucz, f(czytajWpis(klucz) ?? pustyWpis(p.wpis?.start ?? new Date().toISOString())));
      if (wyslij) window.dispatchEvent(new Event("pos-trening"));
    },
    [klucz, p.wpis?.start]
  );

  const wpisz = (w: PozycjaTreningu, i: number, pole: Partial<PoleSerii>) => {
    if (zle === idSerii(w.id, i)) setZle(null);
    setRobocze((r) => {
      const l = [...(r[w.id] ?? [])];
      while (l.length <= i) l.push({});
      l[i] = { ...l[i], ...pole };
      return { ...r, [w.id]: l };
    });
  };
  const czyscRobocze = (id: string, i: number) =>
    setRobocze((r) => {
      const l = [...(r[id] ?? [])];
      if (l[i]) l[i] = {};
      return { ...r, [id]: l };
    });

  /** Zapisuje serię; false, gdy w polach jest błąd. */
  const zapiszSerie = (w: PozycjaTreningu, i: number): boolean => {
    const pole = poleSerii(p, s, w, i);
    const x = czytajSerie(pole, w.unit);
    if ("blad" in x) {
      setZle(idSerii(w.id, i));
      document.getElementById(`${idSerii(w.id, i)}-${x.blad}`)?.focus();
      return false;
    }
    zmienWpis((k) => dopiszSerie(k, { pozycja: w.id, nr: i + 1, wynik: { cw: cwiczenieTeraz(s, w), ...x } }));
    czyscRobocze(w.id, i);
    return true;
  };

  const zaznacz = (w: PozycjaTreningu, i: number) => {
    if (s.serie[w.id]?.[i]?.gotowa) {
      const { ciezar, ile } = poleSerii(p, s, w, i);
      zmienWpis((k) => dopiszSerie(k, { pozycja: w.id, nr: i + 1, wynik: null }));
      czyscRobocze(w.id, i);
      wpisz(w, i, { ciezar, ile });
      return;
    }
    przygotujDzwiek();
    if (!zapiszSerie(w, i)) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    const n = nastepnaSeria(s, p.pozycje, { pozycja: w.id, i });
    const dalej = n && !(n.pozycja === w.id && n.i === i) ? n : null;
    if (!dalej) return setPrzerwa(null);
    const nw = p.pozycje.find((x) => x.id === dalej.pozycja)!;
    const c = cwiczenia.get(cwiczenieTeraz(s, nw));
    const czas = przerwaPo(s, p.pozycje, w.id, i);
    setPrzerwa(czas ? { od: Date.now(), ...czas, dalej: `Dalej ${nw.nr}, seria ${dalej.i + 1}: ${c?.name ?? ""}` } : null);
    setTimeout(() => {
      const el = document.getElementById(idSerii(dalej.pozycja, dalej.i));
      el?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }, 80);
  };

  const zakoncz = async (wartosc: boolean) => {
    setPytaj(false);
    setPrzerwa(null);
    setPoprawki(false);
    zmienWpis((k) => ({ ...k, zakonczony: { wartosc, wyslano: null } }), false);
    window.scrollTo({ top: 0 });
    odswiezony.current = true;
    if (await wyslijWpisy(p.zawodnik)) {
      if (bezSieci) location.reload(); // sieć wróciła, więc otwórz zwykłą stronę
      else router.refresh();
    }
    else {
      odswiezony.current = false;
      window.dispatchEvent(new Event("pos-trening")); // kolejne próby
    }
  };

  const c = film ? cwiczenia.get(film) : undefined;
  return (
    <>
      <header className="sticky top-0 z-10 -mx-3 flex flex-col gap-2 bg-strona/90 px-3 pt-2 pb-2.5 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-3">
          <Link href="/zawodnik/plan" className="text-sm font-semibold no-underline">
            ← Plan
          </Link>
          <span role="status" className={`text-right text-[12px] ${wysylka.stan === "blad" ? "font-semibold text-ostrzezenie" : "text-szary"}`}>
            {wysylka.stan === "blad" ? wysylka.tekst : czeka && wysylka.stan === "siec" ? `Brak sieci. W telefonie czeka: ${czeka}` : wysylka.stan === "wysylam" ? "Zapisywanie…" : suma.gotowe && !czeka ? "✓ Zapisano" : ""}
          </span>
        </div>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="m-0 text-xl leading-tight font-extrabold tracking-[-0.02em]">Trening {p.nazwa}</h1>
            <p className="m-0 truncate text-[12px] text-szary">
              {p.program} · tydzień {p.tydzien} z {p.tygodni}
            </p>
          </div>
          <span className="shrink-0 font-mono text-sm font-bold">
            {suma.gotowe}/{suma.gotowe + suma.zostalo} serii
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-tlo" aria-hidden="true">
          <div className="h-full rounded-full bg-ok transition-[width]" style={{ width: `${suma.gotowe + suma.zostalo ? (100 * suma.gotowe) / (suma.gotowe + suma.zostalo) : 0}%` }} />
        </div>
      </header>

      {zamkniety ? (
        <p className="karta m-0 text-sm text-szary">Czas na wpisy do tego treningu minął. Jeśli trzeba coś poprawić, napisz do trenera.</p>
      ) : (
        s.zakonczony && (
          <section className="karta flex flex-col gap-3 bg-ok-tlo">
            <h2 className="naglowek">Trening zrobiony</h2>
            <p className="m-0 text-sm">
              Zrobione serie: <b>{suma.gotowe}</b>
              {suma.zostalo ? `, pominięte: ${suma.zostalo}` : ""}. {niewyslane ? "Wyślą się, gdy wróci sieć. Wtedy zapytamy też o ocenę treningu." : "Trener widzi Twoje wyniki."}
            </p>
            <div className="flex flex-wrap gap-2">
              {bezSieci && !niewyslane && (
                <a href={adresTreningu(p.sesja, p.tydzien)} className="przycisk">
                  Oceń trening
                </a>
              )}
              <Link href="/zawodnik/plan" className="przycisk-jasny">
                Wróć do planu
              </Link>
              {!poprawki && (
                <button type="button" className="przycisk-jasny" onClick={() => setPoprawki(true)}>
                  Popraw wpisy
                </button>
              )}
            </div>
          </section>
        )
      )}

      {ocena && skonczony && !poprawki && <OcenaSesji key={`${ocena.wpis}:${ocena.zgoda}`} dane={ocena} />}

      {!!p.rozgrzewka.length && !s.zakonczony && !zamkniety && <Rozgrzewka p={p} s={s} cwiczenia={cwiczenia} otworz={setFilm} zmien={(rozgrzewka) => zmienWpis((k) => ({ ...k, rozgrzewka }), false)} />}

      {bloki(p.pozycje).map((blok) => (
        <section key={blok[0].id} className="karta flex flex-col gap-5 p-4 sm:p-5" aria-label={blok.length > 1 ? `Superseria ${blok.map((w) => w.nr).join(", ")}` : undefined}>
          {blok.length > 1 && <p className="m-0 -mb-3 text-[12px] font-bold text-akcent">Superseria: rób na zmianę</p>}
          {blok.map((w) => {
            const cw = cwiczenieTeraz(s, w);
            const plan = cwiczenia.get(w.cw);
            return (
              <KartaPozycji
                key={w.id}
                w={w}
                c={cwiczenia.get(cw)}
                latwiejsze={plan?.easier_exercise_id ? cwiczenia.get(plan.easier_exercise_id) : undefined}
                zamienione={cw !== w.cw}
                zamien={() => {
                  const na = cw === w.cw ? plan!.easier_exercise_id! : w.cw;
                  setWybor((x) => ({ ...x, [w.id]: na }));
                  setRobocze((r) => ({ ...r, [w.id]: [] })); // inne ćwiczenie = inny ciężar
                }}
                poprzednio={p.poprzednie[cw]}
                podpowiedz={tylkoOdczyt || s.serie[w.id]?.some((x) => x?.gotowa) ? null : podpowiedzCiezaru(p, w, cw)}
                uzyj={(ciezar, ile) => setRobocze((r) => ({ ...r, [w.id]: Array.from({ length: ileSerii(s, w) }, () => ({ ciezar: ciezar === null ? "" : liczba(ciezar), ile: String(ile) })) }))}
                otworz={() => setFilm(cw)}
                tylkoOdczyt={tylkoOdczyt}
                dodaj={ileSerii(s, w) < MAKS_SERII ? () => setDodane((d) => ({ ...d, [w.id]: (s.dodatkowe[w.id] ?? 0) + 1 })) : undefined}
              >
                {Array.from({ length: ileSerii(s, w) }, (_, i) => {
                  const pole = poleSerii(p, s, w, i);
                  const id = idSerii(w.id, i);
                  const teraz = !tylkoOdczyt && nast?.pozycja === w.id && nast.i === i;
                  const blad = zle === id;
                  const styl = `h-12 w-full min-w-0 rounded-md border bg-tlo-pole px-2 text-center font-mono text-[18px] font-bold outline-none focus:border-glowny focus:ring-2 focus:ring-akcent/30 disabled:opacity-100 ${pole.gotowa ? "border-transparent text-ok" : blad ? "border-ostrzezenie" : "border-ramka text-atrament"}`;
                  const popraw = () => pole.gotowa && robocze[w.id]?.[i] && Object.keys(robocze[w.id][i]).length > 0 && zapiszSerie(w, i);
                  return (
                    <li key={i} id={id} className={`grid scroll-mt-32 scroll-mb-40 grid-cols-[1.4rem_1fr_1fr_3.25rem] items-center gap-2 rounded-xl p-1 ${teraz ? "bg-blekit" : ""}`}>
                      <span className="text-center font-mono text-sm text-szary">{i + 1}</span>
                      <input id={`${id}-ciezar`} className={styl} value={pole.ciezar} disabled={tylkoOdczyt} inputMode="decimal" enterKeyHint="next" autoComplete="off" maxLength={7} placeholder="–" aria-label={`Seria ${i + 1}: ciężar w kg`} onFocus={(e) => e.target.select()} onChange={(e) => wpisz(w, i, { ciezar: e.target.value })} onBlur={popraw} />
                      <input id={`${id}-ile`} className={styl} value={pole.ile} disabled={tylkoOdczyt} inputMode={w.unit === "meters" ? "decimal" : "numeric"} enterKeyHint="done" autoComplete="off" maxLength={6} aria-label={`Seria ${i + 1}: ${JEDNOSTKA[w.unit]}`} aria-invalid={blad || undefined} onFocus={(e) => e.target.select()} onChange={(e) => wpisz(w, i, { ile: e.target.value })} onBlur={popraw} />
                      <button
                        type="button"
                        aria-pressed={pole.gotowa}
                        aria-label={`Seria ${i + 1} zrobiona`}
                        disabled={tylkoOdczyt}
                        className={`grid h-12 place-items-center rounded-md text-xl font-bold transition ${pole.gotowa ? "bg-ok text-ciemny" : teraz ? "bg-akcent text-ciemny" : "border border-ramka bg-tlo text-szary"} ${tylkoOdczyt && !pole.gotowa ? "opacity-40" : ""}`}
                        onClick={() => zaznacz(w, i)}
                      >
                        ✓
                      </button>
                      {blad && <p className="col-span-4 m-0 text-center text-[12px] font-semibold text-ostrzezenie">Sprawdź ciężar i {w.unit === "reps" ? "liczbę powtórzeń" : w.unit === "seconds" ? "liczbę sekund" : "liczbę metrów"}.</p>}
                    </li>
                  );
                })}
              </KartaPozycji>
            );
          })}
        </section>
      ))}

      {!p.pozycje.length && <p className="karta m-0 text-sm text-szary">Trener nie wpisał jeszcze ćwiczeń do tej sesji.</p>}

      {!tylkoOdczyt && !!p.pozycje.length && (
        <section className="karta flex flex-col gap-3">
          {pytaj && suma.zostalo ? (
            <>
              <p className="m-0 text-sm font-semibold">{suma.gotowe ? `Nie zaznaczono serii: ${suma.zostalo}. Zakończyć mimo to?` : "Nie zaznaczono żadnej serii. Zaznacz to, co udało się zrobić."}</p>
              <div className="flex flex-wrap gap-2">
                {!!suma.gotowe && (
                  <button type="button" className="przycisk" onClick={() => zakoncz(true)}>
                    Zakończ trening
                  </button>
                )}
                <button type="button" className="przycisk-jasny" onClick={() => setPytaj(false)}>
                  Wracam do ćwiczeń
                </button>
              </div>
            </>
          ) : (
            <button type="button" className={suma.zostalo ? "przycisk-jasny min-h-12" : "przycisk-akcent min-h-12"} onClick={() => (suma.zostalo ? setPytaj(true) : zakoncz(true))}>
              {poprawki ? "Zapisz poprawki" : "Zakończ trening"}
            </button>
          )}
        </section>
      )}

      {przerwa && !tylkoOdczyt && (
        <>
          <div className="h-16" aria-hidden="true" />
          <LicznikPrzerwy przerwa={przerwa} zmien={setPrzerwa} />
        </>
      )}

      {c && (
        <Okno tytul={pelnaNazwa(c)} zamknij={() => setFilm(null)} szerokosc="max-w-5xl">
          <KartaCwiczenia key={c.id} cwiczenie={c} latwiejsze={cwiczenia.get(c.easier_exercise_id ?? "")} trudniejsze={cwiczenia.get(c.harder_exercise_id ?? "")} otworz={setFilm} bezNaglowka />
        </Okno>
      )}
    </>
  );
}

function KartaPozycji({ w, c, latwiejsze, zamienione, zamien, poprzednio, podpowiedz, uzyj, otworz, tylkoOdczyt, dodaj, children }: {
  w: PozycjaTreningu;
  c?: Cwiczenie;
  latwiejsze?: Cwiczenie;
  zamienione: boolean;
  zamien: () => void;
  poprzednio?: PaczkaTreningu["poprzednie"][string];
  podpowiedz: ReturnType<typeof podpowiedzCiezaru>;
  uzyj: (ciezar: number | null, ile: number) => void;
  otworz: () => void;
  tylkoOdczyt: boolean;
  dodaj?: () => void;
  children: React.ReactNode;
}) {
  const [tempo, setTempo] = useState(false);
  // przy łatwiejszym wariancie ciężar trenera nie obowiązuje
  const szczegoly = szczegolyPlanu(zamienione ? { ...w, ciezar: null, procent: null } : w);
  return (
    <article className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <h2 className="m-0 min-w-0 text-[17px] leading-snug font-bold">
          <span className="mr-1.5 font-mono text-szary">{w.nr}</span>
          {c?.name ?? "Ćwiczenie"}
          {c?.name_pl && <span className="block text-[13px] font-normal text-szary">({c.name_pl})</span>}
        </h2>
        {c && (
          <button type="button" className="przycisk-jasny shrink-0 px-3" onClick={otworz}>
            {c.animation_path || c.video_url ? "▶ Film" : "Opis"}
          </button>
        )}
      </div>
      <p className="m-0 text-sm">
        <b className="font-mono">{planSerii(w)}</b>
        {szczegoly && <span className="text-szary"> · {szczegoly}</span>}
        {w.tempo && (
          <>
            <span className="text-szary"> · </span>
            <button type="button" aria-expanded={tempo} className="font-semibold text-glowny underline decoration-dotted underline-offset-4" onClick={() => setTempo((x) => !x)}>
              tempo {w.tempo}
            </button>
          </>
        )}
      </p>
      {tempo && w.tempo && <p className="m-0 rounded-md bg-tlo p-2.5 text-[13px]">{opisTempa(w.tempo)}</p>}
      {w.uwaga && <p className="m-0 border-l-2 border-l-akcent pl-2.5 text-[13px] whitespace-pre-line">{w.uwaga}</p>}
      {poprzednio && (
        <p className="m-0 text-[13px] text-szary">
          Poprzednio ({dataPL(poprzednio.dzien)}): {poprzednio.serie.map((x) => tekstWyniku(x, w.unit)).join(", ")}
        </p>
      )}
      {podpowiedz &&
        ("pierwszy" in podpowiedz ? (
          <p className="m-0 rounded-md bg-blekit p-2.5 text-[13px]">{podpowiedz.opis}</p>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-md bg-blekit p-2 pl-2.5 text-[13px]">
            <span>
              Podpowiedź: <b className="font-mono">{tekstWyniku(podpowiedz, w.unit)}</b>
              <span className="block text-szary">{podpowiedz.opis}</span>
            </span>
            <button type="button" className="przycisk-jasny shrink-0 px-3" aria-label={`Użyj podpowiedzi: ${tekstWyniku(podpowiedz, w.unit)}`} onClick={() => uzyj(podpowiedz.ciezar, podpowiedz.ile)}>
              Użyj
            </button>
          </div>
        ))}
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        <li className="grid grid-cols-[1.4rem_1fr_1fr_3.25rem] gap-2 px-1 text-center text-[11px] text-szary" aria-hidden="true">
          <span />
          <span>kg</span>
          <span>
            {JEDNOSTKA[w.unit]}
            {w.na_strone ? " na stronę" : ""}
          </span>
          <span />
        </li>
        {children}
      </ol>
      {!tylkoOdczyt && (
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {dodaj && (
            <button type="button" className="min-h-9 text-[13px] font-semibold text-glowny" onClick={dodaj}>
              + Dodaj serię
            </button>
          )}
          {(zamienione || latwiejsze) && (
            <button type="button" className="min-h-9 text-left text-[13px] font-semibold text-glowny" onClick={zamien}>
              {zamienione ? "Wróć do ćwiczenia z planu" : `Zamień na łatwiejsze: ${latwiejsze!.name}`}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function Rozgrzewka({ p, s, cwiczenia, otworz, zmien }: { p: PaczkaTreningu; s: StanTreningu; cwiczenia: Map<string, Cwiczenie>; otworz: (id: string) => void; zmien: (r: boolean[]) => void }) {
  const ile = p.rozgrzewka.filter((_, i) => s.rozgrzewka[i]).length;
  const cala = ile === p.rozgrzewka.length;
  const zaczete = Object.values(s.serie).some((l) => l.some((x) => x?.gotowa));
  const [otwarta, setOtwarta] = useState(true);
  const poprzednio = useRef(false);
  useEffect(() => {
    if ((cala || zaczete) && !poprzednio.current) setOtwarta(false);
    poprzednio.current = cala || zaczete;
  }, [cala, zaczete]);
  return (
    <section className="karta flex flex-col gap-2 p-4 sm:p-5">
      <button type="button" aria-expanded={otwarta} className="flex items-center justify-between gap-3 text-left" onClick={() => setOtwarta((x) => !x)}>
        <span className="naglowek">Rozgrzewka</span>
        <span className={`text-[13px] font-semibold ${cala ? "text-ok" : "text-szary"}`}>
          {cala ? "✓ zrobiona" : `${ile}/${p.rozgrzewka.length}`} {otwarta ? "▴" : "▾"}
        </span>
      </button>
      {otwarta && (
        <ul className="m-0 flex list-none flex-col p-0">
          {p.rozgrzewka.map((r, i) => {
            const c = cwiczenia.get(r.cw);
            return (
              <li key={i} className="flex items-center gap-3 border-t border-linia py-1.5 first:border-t-0">
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" className="size-6 shrink-0 accent-[#6be0a6]" checked={!!s.rozgrzewka[i]} onChange={(e) => zmien(p.rozgrzewka.map((_, j) => (j === i ? e.target.checked : !!s.rozgrzewka[j])))} />
                  <span className={`min-w-0 text-sm ${s.rozgrzewka[i] ? "text-szary" : ""}`}>
                    <b>{c ? pelnaNazwa(c) : "Ćwiczenie"}</b>
                    <span className="block text-[13px] text-szary">{[r.ilosc, r.tempo && `tempo ${r.tempo}`, r.uwaga].filter(Boolean).join(" · ")}</span>
                  </span>
                </label>
                {c && (
                  <button type="button" className="min-h-11 shrink-0 px-2 text-[13px] font-semibold text-glowny" aria-label={`Film i opis: ${c.name}`} onClick={() => otworz(c.id)}>
                    {c.animation_path || c.video_url ? "▶ Film" : "Opis"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
