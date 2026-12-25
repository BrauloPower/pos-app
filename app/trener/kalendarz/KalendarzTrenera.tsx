"use client";

import { UwagiPodTreningiem } from "@/components/silownia/UwagiZawodnikow";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { EdytorTreningu, type Kategoria, type TreningWEdytorze } from "@/components/plan/EdytorTreningu";
import { NotatkaPodglad, SAMOPOCZUCIE } from "@/components/plan/NotatkaPodglad";
import { Schodki, Slupki } from "@/components/plan/Schodki";
import { zlaOcena } from "@/lib/ocena";
import { czas, czasGodz, KOLOR_SPORTU, liczbaPL, ODCZUCIA, procent, rodzajSportu } from "@/lib/format-sport";
import { dataPL, dniTygodnia, dodajDni, krotkiDzien, numerTygodnia, poniedzialek, roznicaDni } from "@/lib/daty";
import { parsujKroki, SPORTY } from "@/lib/plan/kroki";
import type { ProgiSportow } from "@/lib/plan/progi";
import type { ElementPlanu, InnyWpis, TydzienKalendarza, Wykonanie } from "@/lib/plan/kalendarz";
import { ciastkoKalendarza } from "@/lib/plan/ostatni-kalendarz";
import type { Analiza } from "@/lib/plan/analiza";
import type { Porownanie } from "@/lib/plan/porownanie";
import { ocenaWykonania, type StanWykonania } from "@/lib/plan/strefy-czas";
import type { WpisZawodow } from "@/components/plan/Zawody";
import { OknoDodawania, type Dodawanie } from "./OknoDodawania";
import { OknoFtp, type Mftp } from "./OknoFtp";
import { PanelAnalizy, PrzyciskAnalizy } from "./PanelAnalizy";
import { PanelPorownania, StrefyTygodnia, Tsb } from "./Strefy";
import { WyborZawodnika, type ZawodnikNaLiscie } from "./WyborZawodnika";
import { dodajZBiblioteki, pobierzKalendarz, usunTreningi, wklej, wyslijTydzien, zapiszTrening, zapiszWBibliotece } from "./actions";

interface PozycjaBiblioteki {
  id: string;
  name: string;
  sport: string;
  category_id: string | null;
  subtype_id: string | null;
  description: string | null;
  steps: unknown;
  duration_secs: number | null;
  tss_est: number | null;
}

type Schowek = { tryb: "kopiuj" | "wytnij"; elementy: { id: string; przesuniecie: number }[]; opis: string };
type Wynik = { ok?: string; blad?: string };

const KLUCZ = "pos-schowek-planu";
const DOCZYTAJ = 4;
/** Na komputerze mieszczą się 2 tygodnie i sam pasek trzeciego (widać, że można przewinąć dalej). */
const WYSOKOSCI = { "--kal": "max(620px, calc(100dvh - 150px))", "--tydz": "calc((var(--kal) - 84px) / 2)" } as React.CSSProperties;
/** Zwarty czas: „1:35 h” → „1:35”. */
const hmm = (s: number | null) => czasGodz(s).replace(" h", "");
const znak = (x: number, dec = 0) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${liczbaPL(Math.abs(x), dec)}`;
const SPORT: Record<string, string> = Object.fromEntries(SPORTY.map((s) => [s.kod, s.nazwa]));
const SKROT_SPORTU: Record<string, string> = { Ride: "ROWER", VirtualRide: "ERG", Run: "BIEG", Swim: "PŁYW.", WeightTraining: "SIŁA", Yoga: "JOGA", NordicSki: "NARTY", Hike: "GÓRY", Other: "INNE" };

function czytajSchowek(): Schowek | null {
  try {
    const s = localStorage.getItem(KLUCZ);
    return s ? (JSON.parse(s) as Schowek) : null;
  } catch {
    return null;
  }
}

const OPIS_STANU: Record<StanWykonania, string> = { zielony: "zgodnie z planem (±15%)", pomaranczowy: "inaczej niż w planie", czerwony: "poniżej 30% planu", niebieski: "zrobiony, bez porównania z planem" };
const OPIS_WYSYLKI = { niewysłany: "Jeszcze niewysłany do intervals.icu", zmieniony: "Zmieniony po wysłaniu – wyślij ponownie do intervals.icu" };
const kolorSportu = (sport: string | null) => KOLOR_SPORTU[rodzajSportu(sport)];

export function KalendarzTrenera({
  zawodnicy,
  zawodnik,
  cel,
  dzis,
  poczatek,
  biblioteka,
  kategorie,
  progi,
  mftp,
  analiza,
  porownanie,
  zawody,
}: {
  zawodnicy: ZawodnikNaLiscie[];
  zawodnik: { id: string; nazwa: string; polaczony: boolean };
  cel: string;
  dzis: string;
  poczatek: TydzienKalendarza[];
  biblioteka: PozycjaBiblioteki[];
  kategorie: Kategoria[];
  progi: Promise<ProgiSportow>; // dochodzą po kalendarzu (intervals.icu)
  mftp: Promise<Mftp>;
  analiza: Analiza;
  porownanie: Porownanie;
  zawody: WpisZawodow[];
}) {
  const router = useRouter();
  const [tygodnie, setTygodnie] = useState(poczatek);
  const [schowek, setSchowek] = useState<Schowek | null>(null);
  const [edytor, setEdytor] = useState<TreningWEdytorze | null>(null);
  const [panel, setPanel] = useState<"biblioteka" | "analiza" | "porownanie" | null>(null);
  const [dodaj, setDodaj] = useState<Dodawanie | null>(null);
  const [notatka, setNotatka] = useState<string | null>(null);
  const [stan, setStan] = useState<Wynik>({});
  const [trwa, start] = useTransition();
  const [zmienia, zmien] = useTransition();
  const [nowyZawodnik, setNowyZawodnik] = useState(zawodnik.id);
  const [laduje, setLaduje] = useState<"gora" | "dol" | null>(null);
  const [szukaj, setSzukaj] = useState("");
  const [kat, setKat] = useState("");
  const przewijak = useRef<HTMLDivElement>(null);
  const gora = useRef<HTMLDivElement>(null);
  const dol = useRef<HTMLDivElement>(null);
  const kotwica = useRef<{ wys: number; top: number } | null>(null);
  const doPrzewiniecia = useRef<string | null>(cel);
  const [widocznyTydzien, setWidocznyTydzien] = useState(cel);

  useEffect(() => {
    setSchowek(czytajSchowek());
    const f = () => setSchowek(czytajSchowek());
    window.addEventListener("storage", f);
    return () => window.removeEventListener("storage", f);
  }, []);

  // Przewinięcie do wybranego tygodnia / zachowanie pozycji po doczytaniu tygodni u góry
  useLayoutEffect(() => {
    const el = przewijak.current;
    if (!el) return;
    if (kotwica.current) {
      el.scrollTop = kotwica.current.top + (el.scrollHeight - kotwica.current.wys);
      kotwica.current = null;
    }
    if (doPrzewiniecia.current) {
      const t = el.querySelector<HTMLElement>(`[data-tydzien="${doPrzewiniecia.current}"]`);
      if (t) {
        el.scrollTop = t.offsetTop - 30;
        doPrzewiniecia.current = null;
      }
    }
  }, [tygodnie]);

  const doczytaj = useCallback(
    async (kierunek: "gora" | "dol") => {
      if (laduje || !tygodnie.length || doPrzewiniecia.current) return;
      setLaduje(kierunek);
      try {
        if (kierunek === "gora") {
          const nowe = await pobierzKalendarz(zawodnik.id, dodajDni(tygodnie[0].pon, -7 * DOCZYTAJ), DOCZYTAJ);
          const el = przewijak.current;
          if (el) kotwica.current = { wys: el.scrollHeight, top: el.scrollTop };
          setTygodnie((t) => [...nowe.filter((n) => !t.some((x) => x.pon === n.pon)), ...t]);
        } else {
          const nowe = await pobierzKalendarz(zawodnik.id, dodajDni(tygodnie.at(-1)!.pon, 7), DOCZYTAJ);
          setTygodnie((t) => [...t, ...nowe.filter((n) => !t.some((x) => x.pon === n.pon))]);
        }
      } finally {
        setLaduje(null);
      }
    },
    [laduje, tygodnie, zawodnik.id]
  );

  // Doczytywanie przy dojściu do krawędzi
  useEffect(() => {
    const el = przewijak.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (wpisy) => {
        for (const w of wpisy) {
          if (!w.isIntersecting) continue;
          if (w.target === gora.current) void doczytaj("gora");
          if (w.target === dol.current) void doczytaj("dol");
        }
      },
      { root: el, rootMargin: "150px 0px" }
    );
    if (gora.current) obs.observe(gora.current);
    if (dol.current) obs.observe(dol.current);
    return () => obs.disconnect();
  }, [doczytaj]);

  // Zapamiętaj otwarty plan, żeby wrócić do niego z innych zakładek
  useEffect(() => {
    document.cookie = ciastkoKalendarza(zawodnik.id, widocznyTydzien);
  }, [zawodnik.id, widocznyTydzien]);

  // Tydzień na górze ekranu (miesiąc w nagłówku, nawigacja)
  const naPrzewiniecie = () => {
    const el = przewijak.current;
    if (!el) return;
    let akt = tygodnie[0]?.pon;
    for (const t of el.querySelectorAll<HTMLElement>("[data-tydzien]")) {
      if (t.offsetTop - 36 <= el.scrollTop) akt = t.dataset.tydzien!;
    }
    if (akt && akt !== widocznyTydzien) setWidocznyTydzien(akt);
  };

  const idzDo = async (dzien: string) => {
    const pon = poniedzialek(dzien);
    const el = przewijak.current;
    const t = el?.querySelector<HTMLElement>(`[data-tydzien="${pon}"]`);
    if (el && t) {
      el.scrollTo({ top: t.offsetTop - 30, behavior: "smooth" });
      setWidocznyTydzien(pon);
      return;
    }
    setLaduje("dol");
    try {
      const nowe = await pobierzKalendarz(zawodnik.id, dodajDni(pon, -14), 7);
      doPrzewiniecia.current = pon;
      setWidocznyTydzien(pon);
      setTygodnie(nowe);
    } finally {
      setLaduje(null);
    }
  };

  const odswiez = useCallback(async () => {
    if (!tygodnie.length) return;
    const el = przewijak.current;
    const top = el?.scrollTop ?? 0;
    const nowe = await pobierzKalendarz(zawodnik.id, tygodnie[0].pon, tygodnie.length);
    setTygodnie(nowe);
    requestAnimationFrame(() => {
      if (el) el.scrollTop = top;
    });
  }, [tygodnie, zawodnik.id]);

  const akcja = (f: () => Promise<Wynik>) =>
    start(async () => {
      const w = await f();
      setStan(w);
      await odswiez();
    });

  const ustawSchowek = (s: Schowek | null) => {
    try {
      if (s) localStorage.setItem(KLUCZ, JSON.stringify(s));
      else localStorage.removeItem(KLUCZ);
    } catch {}
    setSchowek(s);
    if (s) setStan({ ok: `${s.tryb === "kopiuj" ? "Skopiowano" : "Wycięto"}: ${s.opis}. „Wklej” w dniu docelowym (także u innego zawodnika).` });
  };
  const doSchowka = (tryb: Schowek["tryb"], lista: ElementPlanu[], opis: string) => {
    if (!lista.length) return setStan({ blad: "Brak treningów z aplikacji do skopiowania." });
    const pierwszy = lista.map((e) => e.day).sort()[0];
    ustawSchowek({ tryb, opis, elementy: lista.map((e) => ({ id: e.id, przesuniecie: roznicaDni(pierwszy, e.day) })) });
  };
  const wklejTu = (dzien: string) => {
    if (!schowek) return;
    akcja(async () => {
      const w = await wklej({ tryb: schowek.tryb, elementy: schowek.elementy, athlete_id: zawodnik.id, dzien });
      if (w.ok && schowek.tryb === "wytnij") ustawSchowek(null);
      return w;
    });
  };

  // Przeciąganie: trening między dniami (Alt = kopia), trening z biblioteki na dzień
  const upusc = (e: React.DragEvent, dzien: string) => {
    const plan = e.dataTransfer.getData("text/plan");
    const bib = e.dataTransfer.getData("text/biblioteka");
    if (!plan && !bib) return;
    e.preventDefault();
    if (bib) return akcja(() => dodajZBiblioteki(bib, zawodnik.id, dzien));
    const { id, day } = JSON.parse(plan) as { id: string; day: string };
    if (day === dzien && !e.altKey) return;
    akcja(() => wklej({ tryb: e.altKey ? "kopiuj" : "wytnij", elementy: [{ id, przesuniecie: 0 }], athlete_id: zawodnik.id, dzien }));
  };

  const zBiblioteki = useMemo(() => {
    const q = szukaj.trim().toLowerCase();
    return biblioteka.filter((b) => (!kat || b.category_id === kat || b.subtype_id === kat) && (!q || b.name.toLowerCase().includes(q)));
  }, [biblioteka, szukaj, kat]);

  const biezacy = tygodnie.find((t) => t.pon === poniedzialek(dzis))?.podsumowanie;

  return (
    <section className="flex flex-col gap-2" aria-label="Kalendarz treningów">
      {/* Pasek narzędzi */}
      <div className="relative flex flex-wrap items-center gap-1.5 rounded-lg bg-okno p-2 pr-12 shadow-karta">
        <WyborZawodnika zawodnicy={zawodnicy} wybrany={zmienia ? nowyZawodnik : zawodnik.id}
          wybierz={(id) => {
            setNowyZawodnik(id);
            zmien(() => router.push(`/trener/kalendarz?z=${id}&w=${widocznyTydzien}`));
          }}
        />
        <div className="flex items-center gap-0.5">
          <button type="button" className="przycisk-jasny min-h-8 px-2" title="Tydzień wcześniej" onClick={() => idzDo(dodajDni(widocznyTydzien, -7))}>
            ‹
          </button>
          <input type="month" className="pole w-[118px] px-2 py-1.5 md:w-auto md:px-3" value={widocznyTydzien.slice(0, 7)} onChange={(e) => e.target.value && idzDo(`${e.target.value}-01`)} aria-label="Miesiąc" />
          <button type="button" className="przycisk-jasny min-h-8 px-2" title="Tydzień później" onClick={() => idzDo(dodajDni(widocznyTydzien, 7))}>
            ›
          </button>
        </div>
        <div role="group" aria-label="Widoczne tygodnie" className="flex rounded-full border border-ramka bg-tlo p-0.5">
          {(
            [
              ["Zeszły i ten", -7],
              ["Ten i następny", 0],
            ] as const
          ).map(([nazwa, dni]) => {
            const pon = dodajDni(poniedzialek(dzis), dni);
            return (
              <button key={dni} type="button" aria-pressed={widocznyTydzien === pon} onClick={() => idzDo(pon)} className={`min-h-7 rounded-full px-2.5 text-[13px] font-semibold whitespace-nowrap ${widocznyTydzien === pon ? "bg-white text-ciemny" : "text-atrament hover:bg-wybrany"}`}>
                {nazwa}
              </button>
            );
          })}
        </div>
        <button type="button" className={`min-h-8 px-2.5 ${panel === "biblioteka" ? "przycisk" : "przycisk-jasny"}`} onClick={() => setPanel(panel === "biblioteka" ? null : "biblioteka")}>
          Biblioteka
        </button>
        <PrzyciskAnalizy analiza={analiza} otwarty={panel === "analiza"} przelacz={() => setPanel(panel === "analiza" ? null : "analiza")} />
        <button type="button" aria-expanded={panel === "porownanie"} title="Ostatnie 6 tygodni na tle 3 miesięcy: strefy, TSS, czas, CTL" className={`min-h-8 px-2.5 ${panel === "porownanie" ? "przycisk" : "przycisk-jasny"}`} onClick={() => setPanel(panel === "porownanie" ? null : "porownanie")}>
          6 tyg. / 3 mies.
        </button>
        {schowek && (
          <span className="flex items-center gap-1.5 rounded bg-blekit px-2 py-1 text-[12px]">
            schowek: <b>{schowek.opis}</b> ({schowek.tryb === "kopiuj" ? "kopia" : "wycięte"})
            <button type="button" className="font-bold text-szary" onClick={() => ustawSchowek(null)} aria-label="Wyczyść schowek">
              ×
            </button>
          </span>
        )}
        {!zawodnik.polaczony && <span className="text-[12px] text-ostrzezenie">niepołączony z intervals.icu – plan tylko w aplikacji</span>}
        {(trwa || zmienia) && <span role="status" className="text-[12px] text-szary">{zmienia ? "wczytuję plan…" : "zapisuję…"}</span>}
        <div className="ml-auto flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border border-ramka px-2.5 py-1 md:w-auto md:justify-start md:gap-x-3 md:px-2.5">
          {biezacy && <Tsb duzy dzien={dodajDni(poniedzialek(dzis), 6)} ctl={biezacy.ctl} atl={biezacy.atl} prognoza={biezacy.prognoza} />}
          {zawodnik.polaczony && (
            <Suspense fallback={<span className="text-[12px] text-szary">FTP – wczytuję…</span>}>
              <OknoFtp zawodnikId={zawodnik.id} progi={progi} mftp={mftp} />
            </Suspense>
          )}
        </div>
        <button
          type="button"
          className="przycisk absolute top-2 right-2 size-9 min-h-9 p-0 text-xl leading-none"
          aria-label="Dodaj zawody, komentarz lub wiadomość"
          title="Dodaj zawody, komentarz lub wiadomość"
          onClick={() => setDodaj({ co: "zawody", dzien: widocznyTydzien > dzis ? widocznyTydzien : dzis })}
        >
          +
        </button>
      </div>
      {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}

      <div style={WYSOKOSCI} aria-busy={zmienia} className={`flex gap-2 transition-opacity ${zmienia ? "pointer-events-none opacity-40" : ""} ${panel === "analiza" || panel === "porownanie" ? "flex-col-reverse lg:flex-row" : ""}`}>
        {/* Tygodnie */}
        <div ref={przewijak} onScroll={naPrzewiniecie} className="relative h-(--kal) min-w-0 snap-y snap-proximity scroll-pt-[30px] flex-1 overflow-y-auto overscroll-contain">
          {/* Nagłówek dni tygodnia */}
          <div className="sticky top-0 z-10 hidden grid-cols-[repeat(7,minmax(0,1fr))_186px] gap-px rounded-md bg-panel text-[12px] font-semibold text-szary shadow-karta lg:grid">
            {["pon", "wt", "śr", "czw", "pt", "sob", "nd", "tydzień"].map((d) => (
              <span key={d} className="px-1.5 py-1">
                {d}
              </span>
            ))}
          </div>
          <div ref={gora} className="py-1 text-center text-[12px] text-szary">
            {laduje === "gora" ? "wczytuję…" : "↑ wcześniejsze tygodnie"}
          </div>
          <div className="flex flex-col gap-2.5">
            {tygodnie.map((t, i) => (
              <Tydzien
                key={t.pon}
                t={t}
                poprzedni={tygodnie[i - 1] ?? null}
                dzis={dzis}
                schowek={!!schowek}
                pokazNotatke={notatka === t.pon}
                przelaczNotatke={() => setNotatka(notatka === t.pon ? null : t.pon)}
                otworz={(x) => setEdytor(x)}
                dodaj={setDodaj}
                doSchowka={doSchowka}
                wklejTu={wklejTu}
                usun={(e) => {
                  if (confirm(`Usunąć „${e.name}”?`)) akcja(() => usunTreningi([e.id]));
                }}
                wyslij={() => akcja(() => wyslijTydzien(zawodnik.id, t.pon))}
                upusc={upusc}
                zawodnikId={zawodnik.id}
              />
            ))}
          </div>
          <div ref={dol} className="py-2 text-center text-[12px] text-szary">
            {laduje === "dol" ? "wczytuję…" : "↓ kolejne tygodnie"}
          </div>
        </div>

        {panel === "analiza" && (
          <PanelAnalizy
            analiza={analiza}
            nazwa={zawodnik.nazwa}
            zawodnikId={zawodnik.id}
            progi={progi}
            zamknij={() => setPanel(null)}
            otworzTrening={(x) => setEdytor({ name: x.name, sport: x.sport, description: x.description, steps: x.steps, exercises: x.exercises, duration_secs: x.duration_secs, tss_est: x.tss_est, day: x.day && x.day >= dzis ? x.day : dodajDni(dzis, 1) })}
          />
        )}
        {panel === "porownanie" && <PanelPorownania p={porownanie} nazwa={zawodnik.nazwa} zamknij={() => setPanel(null)} />}

        {/* Biblioteka – przeciągnij trening na dzień */}
        {panel === "biblioteka" && (
          <aside className="flex h-(--kal) w-60 shrink-0 flex-col gap-1.5 rounded-lg bg-okno p-2 shadow-karta">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold">Biblioteka</span>
              <Link href={`/trener/biblioteka?z=${zawodnik.id}&w=${widocznyTydzien}`} className="mr-auto ml-2 text-[12px] font-bold">
                zarządzaj
              </Link>
              <button type="button" className="text-szary" onClick={() => setPanel(null)} aria-label="Zamknij">
                ×
              </button>
            </div>
            <input className="pole py-1.5" placeholder="Szukaj…" value={szukaj} onChange={(e) => setSzukaj(e.target.value)} />
            <select className="pole py-1.5" value={kat} onChange={(e) => setKat(e.target.value)} aria-label="Kategoria">
              <option value="">Wszystkie kategorie</option>
              {kategorie.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.parent_id ? `– ${k.name}` : k.name}
                </option>
              ))}
            </select>
            <p className="m-0 text-[11px] text-szary">Przeciągnij trening na dzień w kalendarzu.</p>
            <ul className="m-0 flex min-h-0 flex-1 list-none flex-col gap-1 overflow-y-auto p-0">
              {zBiblioteki.length === 0 && <li className="text-[12px] text-szary">Brak treningów.</li>}
              {zBiblioteki.map((b) => (
                <li
                  key={b.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/biblioteka", b.id);
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  className="cursor-grab rounded-md border border-l-4 border-ramka bg-tlo px-1.5 py-1 hover:border-glowny"
                  style={{ borderLeftColor: kolorSportu(b.sport) }}
                >
                  <span className="block truncate text-[13px] font-bold">{b.name}</span>
                  <span className="block font-mono text-[12px] font-semibold text-szary">
                    {SKROT_SPORTU[b.sport] ?? b.sport} · {czas(b.duration_secs)}
                    {b.tss_est ? ` · ${liczbaPL(b.tss_est)} TSS` : ""}
                  </span>
                  <Schodki kroki={parsujKroki(b.steps)} sport={b.sport} className="mt-0.5 h-4 w-full" />
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>

      {dodaj && <OknoDodawania d={dodaj} zawodnik={zawodnik} zawody={zawody} zmien={setDodaj} zamknij={() => setDodaj(null)} poZmianie={() => void odswiez()} />}

      {edytor && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={() => setEdytor(null)}>
          <div className="h-full w-full max-w-3xl overflow-y-auto bg-panel p-3 shadow-2xl sm:p-4" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <Suspense fallback={<p className="text-sm text-szary">Wczytuję progi zawodnika…</p>}>
            <EdytorZProgami
              key={edytor.id ?? edytor.day ?? "nowy"}
              tytul={edytor.id ? "Edytuj trening" : "Nowy trening"}
              poczatek={edytor}
              dni={dniTygodnia(poniedzialek(edytor.day ?? dzis)).map((d) => ({ dzien: d, etykieta: `${krotkiDzien(d)} ${dataPL(d)}` }))}
              progi={progi}
              zamknij={() => setEdytor(null)}
              zapisz={async (x) => {
                const w = await zapiszTrening({ ...x, id: x.id ?? null, athlete_id: zawodnik.id, day: x.day ?? dzis });
                setStan(w);
                if (w.ok) void odswiez(); // edytor zamyka się od razu, kalendarz dogrywa się w tle
                return w;
              }}
              zapiszWBibliotece={(x) => zapiszWBibliotece({ name: x.name, sport: x.sport, description: x.description, steps: x.steps, exercises: x.exercises, reczne: x.reczne })}
            />
            </Suspense>
          </div>
        </div>
      )}
    </section>
  );
}

/** Edytor potrzebuje progów zawodnika, które mogą dojść chwilę po kalendarzu. */
function EdytorZProgami({ progi, ...reszta }: Omit<React.ComponentProps<typeof EdytorTreningu>, "progi"> & { progi: Promise<ProgiSportow> }) {
  return <EdytorTreningu {...reszta} progi={use(progi)} />;
}

function Tydzien({
  t,
  poprzedni,
  dzis,
  schowek,
  pokazNotatke,
  przelaczNotatke,
  otworz,
  dodaj,
  doSchowka,
  wklejTu,
  usun,
  wyslij,
  upusc,
  zawodnikId,
}: {
  t: TydzienKalendarza;
  poprzedni: TydzienKalendarza | null;
  dzis: string;
  schowek: boolean;
  pokazNotatke: boolean;
  przelaczNotatke: () => void;
  otworz: (x: TreningWEdytorze) => void;
  dodaj: (d: Dodawanie) => void;
  doSchowka: (tryb: "kopiuj" | "wytnij", lista: ElementPlanu[], opis: string) => void;
  wklejTu: (dzien: string) => void;
  usun: (e: ElementPlanu) => void;
  wyslij: () => void;
  upusc: (e: React.DragEvent, dzien: string) => void;
  zawodnikId: string;
}) {
  const [cel, setCel] = useState<string | null>(null);
  const dni = dniTygodnia(t.pon);
  const p = t.podsumowanie;
  const doWyslania = t.elementy.filter((e) => e.wysylka !== "wysłany").length;
  const biezacy = t.pon <= dzis && dzis <= dodajDni(t.pon, 6);

  return (
    <div data-tydzien={t.pon} className="flex snap-start flex-col gap-px">
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 lg:h-[30px] lg:flex-nowrap rounded-t-xl px-3 py-1 text-[12px] text-white ${biezacy ? "bg-linear-to-r from-[#0a6fb3] to-[#6a4bd8]" : "bg-karta-planu"}`}>
        <span className="shrink-0 font-extrabold">
          Tydz. {numerTygodnia(t.pon)} · {dataPL(t.pon)} – {dataPL(dodajDni(t.pon, 6), { day: "numeric", month: "short", year: "numeric" })}
        </span>
        <Tsb dzien={dodajDni(t.pon, 6)} ctl={p.ctl} atl={p.atl} prognoza={p.prognoza} />
        {t.notatka ? (
          <button type="button" className="min-w-0 truncate text-left" onClick={przelaczNotatke} title="Pokaż całą notatkę tygodniową">
            <b className="text-akcent">
              notatka {t.notatka.wellbeing}/5 · {SAMOPOCZUCIE[t.notatka.wellbeing]} {pokazNotatke ? "▴" : "▾"}
            </b>{" "}
            {skrotNotatki(t.notatka)}
          </button>
        ) : t.pon < poniedzialek(dzis) ? (
          <span className="text-ostrzezenie">brak notatki</span>
        ) : null}
        <span className="ml-auto flex shrink-0 flex-wrap items-center gap-2.5 font-bold">
          <button type="button" className="text-blekit-jasny hover:text-white" onClick={() => doSchowka("kopiuj", t.elementy, `tydz. ${numerTygodnia(t.pon)}`)}>
            kopiuj tydz.
          </button>
          <button type="button" className="text-blekit-jasny hover:text-white" onClick={() => doSchowka("wytnij", t.elementy, `tydz. ${numerTygodnia(t.pon)}`)}>
            wytnij tydz.
          </button>
          {schowek && (
            <button type="button" className="text-akcent" onClick={() => wklejTu(t.pon)}>
              wklej od pon.
            </button>
          )}
          <button type="button" className={doWyslania ? "rounded-full bg-akcent px-2.5 text-ciemny" : "text-szary"} disabled={!doWyslania} onClick={wyslij}>
            wyślij do intervals.icu ({doWyslania})
          </button>
        </span>
      </div>
      {pokazNotatke && t.notatka && <NotatkaPodglad notatka={t.notatka} tytul={`Notatka – tydz. ${numerTygodnia(t.pon)}`} />}

      <div className="grid grid-cols-1 gap-px overflow-hidden lg:h-[calc(var(--tydz)-31px)] rounded-b-xl border border-siatka bg-siatka lg:grid-cols-[repeat(7,minmax(0,1fr))_186px]">
        {dni.map((d) => {
          const el = t.elementy.filter((e) => e.day === d);
          const inn = t.inne.filter((x) => x.day === d);
          const zaw = t.zawody.filter((r) => r.day === d);
          return (
            <div
              key={d}
              onDragOver={(e) => {
                const typy = e.dataTransfer.types;
                if (typy.includes("text/plan") || typy.includes("text/biblioteka")) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = typy.includes("text/biblioteka") || e.altKey ? "copy" : "move";
                  if (cel !== d) setCel(d);
                }
              }}
              onDragLeave={() => setCel(null)}
              onDrop={(e) => {
                setCel(null);
                upusc(e, d);
              }}
              className={`group/dzien flex min-h-[56px] gap-1 p-1 lg:min-h-0 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:[scrollbar-width:thin] ${d === dzis ? "bg-dzien-dzis" : d < dzis ? "bg-dzien-byly" : "bg-dzien"} ${cel === d ? "outline-2 -outline-offset-2 outline-akcent" : ""}`}
            >
              <div className="flex w-12 shrink-0 flex-col items-start gap-0.5 lg:w-auto lg:flex-row lg:items-center lg:justify-between">
                <span className={`font-mono text-[12px] font-bold ${d === dzis ? "rounded-full bg-akcent px-1.5 text-ciemny" : "text-atrament"}`}>
                  <span className="lg:hidden">{krotkiDzien(d)} </span>
                  {d.endsWith("-01") ? <b className="text-atrament">{dataPL(d, { day: "numeric", month: "short" })}</b> : dataPL(d, { day: "numeric" })}
                </span>
                <span className="flex flex-col items-start gap-1 text-[11px] font-bold lg:flex-row lg:gap-1.5 lg:opacity-0 lg:group-hover/dzien:opacity-100">
                  <button type="button" className="text-glowny" title="Nowy trening" onClick={() => otworz({ name: "", sport: "Ride", description: "", steps: [], day: d })}>
                    + nowy
                  </button>
                  <button type="button" className="text-szary" title="Zawody, komentarz lub wiadomość" aria-label="Dodaj zawody, komentarz lub wiadomość" onClick={() => dodaj({ co: "komentarz", dzien: d })}>
                    + inne
                  </button>
                  {schowek && (
                    <button type="button" className="text-akcent-ciemny" onClick={() => wklejTu(d)}>
                      wklej
                    </button>
                  )}
                  {el.length > 0 && (
                    <>
                      <button type="button" className="text-szary" title="Kopiuj dzień" onClick={() => doSchowka("kopiuj", el, `${krotkiDzien(d)} ${dataPL(d)}`)}>
                        kop.
                      </button>
                      <button type="button" className="text-szary" title="Wytnij dzień" onClick={() => doSchowka("wytnij", el, `${krotkiDzien(d)} ${dataPL(d)}`)}>
                        wyt.
                      </button>
                    </>
                  )}
                </span>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1 *:shrink-0">
                {zaw.map((r) => (
                  <button key={r.id} type="button" className="truncate rounded bg-ostrzezenie-tlo px-1 py-0.5 text-left text-[11px] font-bold text-ostrzezenie" title={`${r.name} – otwórz zawody`} onClick={() => dodaj({ co: "zawody", dzien: d })}>
                    START {r.priority ?? "?"} · {r.name}
                  </button>
                ))}
                {t.komentarze.filter((k) => k.day === d).map((k) => (
                  <button key={k.id} type="button" className="line-clamp-3 rounded border-l-2 border-akcent bg-tlo px-1.5 py-0.5 text-left text-[11px] whitespace-pre-line text-atrament" title={`${k.content}\n(${k.visible ? "widzi go zawodnik" : "tylko dla Ciebie"}) – kliknij, żeby zmienić`} onClick={() => dodaj({ co: "komentarz", dzien: d, komentarz: k })}>
                    {!k.visible && <b className="text-szary">tylko Ty · </b>}
                    {k.content}
                  </button>
                ))}
                {el.map((e) => (
                  <Karta
                    key={e.id}
                    e={e}
                    zawodnikId={zawodnikId}
                    otworz={() => otworz({ id: e.id, name: e.name, sport: e.sport, description: e.description, steps: e.steps, exercises: e.exercises, program: e.program && `/trener/silownia?p=${e.program}`, duration_secs: e.duration_secs, tss_est: e.tss_est, day: e.day })}
                    kopiuj={() => doSchowka("kopiuj", [e], e.name)}
                    wytnij={() => doSchowka("wytnij", [e], e.name)}
                    usun={() => usun(e)}
                  />
                ))}
                {inn.map((x) => (
                  <InnaKarta key={x.id} x={x} pominiety={x.rodzaj === "intervals" && !x.wykonanie && x.day < dzis} zawodnikId={zawodnikId} />
                ))}
              </div>
            </div>
          );
        })}
        {/* Podsumowanie tygodnia */}
        <div className="grid grid-cols-3 gap-x-2 gap-y-1 bg-panel p-2 font-mono text-[12px] text-white lg:grid-cols-1 lg:content-start lg:gap-y-0 lg:overflow-y-auto lg:px-2 lg:py-1.5 lg:leading-[19px]">
          <Wiersz
            e="TSS"
            v={`${liczbaPL(p.tssWyk)}/${liczbaPL(p.tssPlan)}`}
            dodatek={poprzedni?.podsumowanie.obciazenie ? `${znak((p.obciazenie / poprzedni.podsumowanie.obciazenie - 1) * 100)}%` : undefined}
            opis="Wykonany / zaplanowany. Obok zmiana względem poprzedniego tygodnia (wykonane + to, co zostało w planie)"
          />
          <Wiersz e="Czas" v={`${hmm(p.czasWyk)}/${hmm(p.czasPlan)}`} opis="Wykonany / zaplanowany" />
          <Wiersz
            e="Realizacja"
            v={procent(p.realizacja)}
            dodatek={p.doWykonania ? `${p.wykonane}/${p.doWykonania}` : undefined}
            opis="Średni % czasu w zakresach planu. Obok treningi wykonane / zaplanowane do dziś"
          />
          <Wiersz
            e={p.prognoza ? "CTL prog." : "CTL"}
            v={p.ctl === null ? "—" : liczbaPL(p.ctl)}
            dodatek={p.ctl !== null && poprzedni && poprzedni.podsumowanie.ctl !== null ? znak(p.ctl - poprzedni.podsumowanie.ctl, 1) : undefined}
            opis="Fitness na koniec tygodnia. Obok zmiana w tygodniu"
          />
          <StrefyTygodnia strefy={p.strefy} plan={t.pon > dzis ? p.strefyPlan : null} />
        </div>
      </div>
    </div>
  );
}

/** Notatka tygodniowa w jednej linii: odczucia, realizacja, plany na kolejny tydzień. */
function skrotNotatki(n: NonNullable<TydzienKalendarza["notatka"]>): string {
  const kolejny = [n.next_week_tags?.join(", "), n.next_week_text].filter(Boolean).join(" – ");
  return [n.wellbeing_text, n.realization_text, kolejny && `kolejny tydzień: ${kolejny}`].filter(Boolean).join(" · ");
}

/** Zrobiony trening: czas i TSS względem planu, realizacja, RPE, samopoczucie i komentarz zawodnika. */
function Zrobione({ w, plan, zawodnikId, program, nazwa = "Trening siłowy" }: { w: Wykonanie; plan: { czas: number | null; tss: number | null }; zawodnikId: string; program?: string | null; nazwa?: string }) {
  const [caly, setCaly] = useState(false);
  const ocena = ocenaWykonania(plan, w);
  // Ocena z aplikacji (1–10) zastępuje ogólne samopoczucie z intervals.icu
  const samopoczucie = w.ocena?.samopoczucie ? `samop. ${w.ocena.samopoczucie}` : w.odczucie ? (ODCZUCIA[w.odczucie] ?? "") : "";
  const odczucia = [samopoczucie, w.ocena?.zmeczenie ? `zmęcz. ${w.ocena.zmeczenie}` : "", w.rpe ? `RPE ${liczbaPL(w.rpe)}` : ""].filter(Boolean);
  const zle = (w.ocena?.samopoczucie ? false : (w.odczucie ?? 0) >= 4) || (w.rpe ?? 0) >= 9 || zlaOcena(w.ocena && { feel: w.ocena.samopoczucie, fatigue: w.ocena.zmeczenie });
  const komentarz = [w.ocena?.komentarz, w.komentarz].filter(Boolean).join("\n");
  return (
    <div className="flex flex-col gap-0.5 text-[12px] leading-tight">
      <Link
        href={w.id ? `/trener/raport/${zawodnikId}?plan=1&a=${w.id}` : `/trener/silownia?p=${program}#wyniki`}
        className="flex flex-wrap items-baseline gap-x-1.5 font-mono text-szary no-underline"
        title={`${w.id ? "Otwórz raport. Wykonane / plan" : "Otwórz wyniki. Zrobione serie"}: ${OPIS_STANU[ocena.stan]}${w.interwaly !== null ? `; interwały w zakresie: ${procent(w.interwaly)}` : ""}`}
      >
        {ocena.procent !== null ? (
          <b className="text-[13px] text-atrament">
            {ocena.wg === "TSS" ? "TSS " : ""}
            {ocena.procent}%
          </b>
        ) : (
          <b className="text-[13px] text-atrament">✓</b>
        )}
        {w.czas && w.id ? (
          <span>
            <b className="text-atrament">{hmm(w.czas)}</b>
            {plan.czas ? `/${hmm(plan.czas)}` : ""}
          </span>
        ) : null}
      </Link>
      {w.silownia && (
        <span className="font-mono text-szary">
          serie <b className="text-atrament">{w.silownia.serie}</b>
          {w.silownia.zPlanu ? `/${w.silownia.zPlanu}` : ""}
        </span>
      )}
      {!w.id && w.tss !== null && <span className="font-mono text-szary" title="Bez nagrania z zegarka, więc TSS jest z planu">{liczbaPL(w.tss)} TSS z planu</span>}
      {((w.id && w.tss !== null) || w.realizacja !== null) && (
        <span className="flex flex-wrap gap-x-1.5 font-mono text-szary *:whitespace-nowrap">
          {w.tss !== null && (
            <span title="TSS wykonany / zaplanowany">
              <b className="text-atrament">{liczbaPL(w.tss)}</b>
              {plan.tss ? `/${liczbaPL(plan.tss)}` : ""} TSS
            </span>
          )}
          {w.realizacja !== null && (
            <span title="% czasu treningu w zakresach planu">
              zakres <b className="text-atrament">{procent(w.realizacja)}</b>
            </span>
          )}
        </span>
      )}
      {odczucia.length > 0 && <span title="Samopoczucie na treningu (10 = najlepsze), zmęczenie po treningu (10 = największe), RPE" className={`flex flex-wrap gap-x-1.5 *:whitespace-nowrap ${zle ? "font-bold text-ostrzezenie" : "text-szary"}`}>{odczucia.map((o) => <span key={o}>{o}</span>)}</span>}
      <Slupki slupki={w.slupki} className="wykres-karty" />
      {komentarz && (
        <button type="button" onClick={() => setCaly(!caly)} aria-expanded={caly} title={caly ? "Zwiń" : "Pokaż cały komentarz"} className={`text-left whitespace-pre-line text-atrament italic ${caly ? "" : "line-clamp-2 lg:line-clamp-4"}`}>
          „{komentarz}”
        </button>
      )}
      {w.silownia?.uwagi && <UwagiPodTreningiem uwagi={w.silownia.uwagi} tytul={nazwa} />}
    </div>
  );
}

function Wiersz({ e, v, dodatek, opis }: { e: string; v: string; dodatek?: string; opis?: string }) {
  return (
    <span className="flex items-baseline justify-between gap-1 whitespace-nowrap" title={opis}>
      <span className="text-szary">{e}</span>
      <span>
        <b className="text-white">{v}</b>
        {dodatek && <span className="ml-1 text-[11px] text-szary">{dodatek}</span>}
      </span>
    </span>
  );
}

/** Trening z intervals.icu albo zrobiony poza planem. */
function InnaKarta({ x, pominiety, zawodnikId }: { x: InnyWpis; pominiety: boolean; zawodnikId: string }) {
  const zPlanu = x.rodzaj === "intervals";
  const plan = zPlanu ? { czas: x.czas, tss: x.tss } : { czas: null, tss: null };
  const stan = x.wykonanie ? ocenaWykonania(plan, x.wykonanie).stan : pominiety ? "czerwony" : null;
  return (
    <div className={`relative overflow-hidden rounded-md border py-0.5 pr-1 pl-2.5 ${stan ? `okienko okienko-${stan}` : "border-dashed border-ramka bg-karta-planu"}`} title={zPlanu ? "Trening zaplanowany w intervals.icu" : "Trening poza planem"}>
      <span className="absolute top-0 bottom-0 left-0 w-1.5" style={{ background: kolorSportu(x.sport) }} />
      <NazwaTreningu sport={x.sport} nazwa={x.name} />
      {x.wykonanie ? (
        <Zrobione w={x.wykonanie} plan={plan} zawodnikId={zawodnikId} />
      ) : (
        <>
          <span className="block font-mono text-[12px] text-szary">
            <b className="text-atrament">{hmm(x.czas)}</b>
            {x.tss ? (
              <>
                {" · "}
                <b className="text-atrament">{liczbaPL(x.tss)}</b> TSS
              </>
            ) : null}
            {pominiety ? <b className="text-atrament"> · pominięty</b> : " · intervals.icu"}
          </span>
          <Slupki slupki={x.plan} className="wykres-karty" />
        </>
      )}
    </div>
  );
}

function NazwaTreningu({ sport, nazwa }: { sport: string; nazwa: string }) {
  return (
    <span className="flex items-baseline gap-1">
      {SKROT_SPORTU[sport] && <span className="font-mono text-[11px] font-bold text-szary">{SKROT_SPORTU[sport]}</span>}
      <span className="truncate text-[13px] leading-tight font-bold text-atrament">{nazwa}</span>
    </span>
  );
}

function Karta({ e, zawodnikId, otworz, kopiuj, wytnij, usun }: { e: ElementPlanu; zawodnikId: string; otworz: () => void; kopiuj: () => void; wytnij: () => void; usun: () => void }) {
  const w = e.wykonanie;
  const kroki = parsujKroki(e.steps);
  const zrobiony = w && typeof w === "object" ? w : null;
  const plan = { czas: e.duration_secs, tss: e.tss_est };
  const stan = zrobiony ? ocenaWykonania(plan, zrobiony).stan : w === "pominięty" ? "czerwony" : null;
  return (
    <div
      draggable
      onDragStart={(ev) => {
        ev.dataTransfer.setData("text/plan", JSON.stringify({ id: e.id, day: e.day }));
        ev.dataTransfer.effectAllowed = "copyMove";
      }}
      className={`group/karta relative cursor-grab overflow-hidden rounded-md border py-0.5 pr-1 pl-2.5 ${stan ? `okienko okienko-${stan}` : "border-ramka bg-karta-planu hover:border-glowny"}`}
      title={`${SPORT[e.sport] ?? e.sport} – przeciągnij na inny dzień (Alt = kopia)`}
    >
      <span className="absolute top-0 bottom-0 left-0 w-1.5" style={{ background: kolorSportu(e.sport) }} />
      <button type="button" onClick={otworz} className="block w-full text-left">
        <NazwaTreningu sport={e.sport} nazwa={e.name} />
        {e.motor && <span className="block text-[11px] font-semibold text-glowny">{e.program ? "program siłowy" : "trener motoryczny"}</span>}
        {!zrobiony && (
          <span className="block font-mono text-[12px] text-szary">
            <b className="text-atrament">{hmm(e.duration_secs)}</b>
            {e.tss_est ? (
              <>
                {" · "}
                <b className="text-atrament">{liczbaPL(e.tss_est)}</b> TSS
              </>
            ) : e.tss_est === null && !w ? (
              <b className="text-ostrzezenie"> · wpisz TSS</b>
            ) : null}
            {w === "pominięty" && <b className="text-atrament"> · pominięty</b>}
            {!w && e.wysylka !== "wysłany" && (
              <b className={`ml-1 ${e.wysylka === "zmieniony" ? "text-ostrzezenie" : "text-glowny"}`} role="img" aria-label={OPIS_WYSYLKI[e.wysylka]} title={OPIS_WYSYLKI[e.wysylka]}>
                ↑
              </b>
            )}
          </span>
        )}
        {kroki.length > 0 && !zrobiony?.slupki.length && <Schodki kroki={kroki} sport={e.sport} className="wykres-karty" />}
      </button>
      {zrobiony && <Zrobione w={zrobiony} plan={plan} zawodnikId={zawodnikId} program={e.program} nazwa={e.name} />}
      <span className="absolute top-0.5 right-0.5 hidden gap-1 rounded bg-panel px-0.5 text-[11px] font-bold group-hover/karta:flex">
        <button type="button" className="text-glowny" onClick={kopiuj} title="Kopiuj">
          kop.
        </button>
        <button type="button" className="text-glowny" onClick={wytnij} title="Wytnij">
          wyt.
        </button>
        <button type="button" className="text-ostrzezenie" onClick={usun} title="Usuń">
          ×
        </button>
      </span>
    </div>
  );
}
