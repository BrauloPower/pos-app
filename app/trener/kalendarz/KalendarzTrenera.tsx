"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { EdytorTreningu, type Kategoria, type TreningWEdytorze } from "@/components/plan/EdytorTreningu";
import { NotatkaPodglad, SAMOPOCZUCIE } from "@/components/plan/NotatkaPodglad";
import { Schodki } from "@/components/plan/Schodki";
import { czas, czasGodz, liczbaPL, ODCZUCIA, procent } from "@/lib/format-sport";
import { dataPL, dniTygodnia, dodajDni, krotkiDzien, numerTygodnia, poniedzialek, roznicaDni } from "@/lib/daty";
import { kadencjaTekst, kadencjaTreningu, parsujKroki, SPORTY } from "@/lib/plan/kroki";
import type { ProgiSportow } from "@/lib/plan/progi";
import type { ElementPlanu, TydzienKalendarza, Wykonanie } from "@/lib/plan/kalendarz";
import { ciastkoKalendarza } from "@/lib/plan/ostatni-kalendarz";
import type { Analiza } from "@/lib/plan/analiza";
import { OknoFtp } from "./OknoFtp";
import { PanelAnalizy, PrzyciskAnalizy } from "./PanelAnalizy";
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
/** Na komputerze mieszczą się dokładnie 3 tygodnie: wysokość okna minus nagłówek dni i odstępy. */
const WYSOKOSCI = { "--kal": "max(600px, calc(100dvh - 170px))", "--tydz": "calc((var(--kal) - 54px) / 3)" } as React.CSSProperties;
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

/** Kolor paska statusu (jak „compliance” w TrainingPeaks). */
function kolorStatusu(e: ElementPlanu): string {
  const w = e.wykonanie;
  if (w === "pominięty") return "#FF6B6B";
  if (w && typeof w === "object") {
    if (w.realizacja === null) return "#2DB37A";
    return w.realizacja >= 85 ? "#2DB37A" : w.realizacja >= 70 ? "#F2C230" : "#F08A2C";
  }
  return e.wysylka === "wysłany" ? "#17B7EC" : e.wysylka === "zmieniony" ? "#F08A2C" : "#6F8AA0";
}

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
}: {
  zawodnicy: ZawodnikNaLiscie[];
  zawodnik: { id: string; nazwa: string; polaczony: boolean };
  cel: string;
  dzis: string;
  poczatek: TydzienKalendarza[];
  biblioteka: PozycjaBiblioteki[];
  kategorie: Kategoria[];
  progi: ProgiSportow;
  mftp: { waty: number; dzien: string } | null;
  analiza: Analiza;
}) {
  const router = useRouter();
  const [tygodnie, setTygodnie] = useState(poczatek);
  const [schowek, setSchowek] = useState<Schowek | null>(null);
  const [edytor, setEdytor] = useState<TreningWEdytorze | null>(null);
  const [panel, setPanel] = useState<"biblioteka" | "analiza" | null>(null);
  const [notatka, setNotatka] = useState<string | null>(null);
  const [stan, setStan] = useState<Wynik>({});
  const [trwa, start] = useTransition();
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

  return (
    <section className="flex flex-col gap-2" aria-label="Kalendarz treningów">
      {/* Pasek narzędzi */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-okno p-2 shadow-karta">
        <WyborZawodnika zawodnicy={zawodnicy} wybrany={zawodnik.id} wybierz={(id) => router.push(`/trener/kalendarz?z=${id}&w=${widocznyTydzien}`)} />
        <div className="flex items-center gap-0.5">
          <button type="button" className="przycisk-jasny min-h-8 px-2" title="Miesiąc wcześniej" onClick={() => idzDo(dodajDni(widocznyTydzien, -28))}>
            «
          </button>
          <button type="button" className="przycisk-jasny min-h-8 px-2" title="Tydzień wcześniej" onClick={() => idzDo(dodajDni(widocznyTydzien, -7))}>
            ‹
          </button>
          <input type="month" className="pole w-auto py-1.5" value={widocznyTydzien.slice(0, 7)} onChange={(e) => e.target.value && idzDo(`${e.target.value}-01`)} aria-label="Miesiąc" />
          <button type="button" className="przycisk-jasny min-h-8 px-2" title="Tydzień później" onClick={() => idzDo(dodajDni(widocznyTydzien, 7))}>
            ›
          </button>
          <button type="button" className="przycisk-jasny min-h-8 px-2" title="Miesiąc później" onClick={() => idzDo(dodajDni(widocznyTydzien, 28))}>
            »
          </button>
          <button type="button" className="przycisk-jasny min-h-8 px-2.5" onClick={() => idzDo(dodajDni(dzis, -7))} title="Poprzedni, bieżący i następny tydzień">
            Dziś
          </button>
        </div>
        <button type="button" className={`min-h-8 px-2.5 ${panel === "biblioteka" ? "przycisk" : "przycisk-jasny"}`} onClick={() => setPanel(panel === "biblioteka" ? null : "biblioteka")}>
          Biblioteka
        </button>
        <Link href={`/trener/biblioteka?z=${zawodnik.id}&w=${widocznyTydzien}`} className="text-[12px] font-bold">
          zarządzaj biblioteką
        </Link>
        <PrzyciskAnalizy analiza={analiza} otwarty={panel === "analiza"} przelacz={() => setPanel(panel === "analiza" ? null : "analiza")} />
        {schowek && (
          <span className="flex items-center gap-1.5 rounded bg-blekit px-2 py-1 text-[12px]">
            schowek: <b>{schowek.opis}</b> ({schowek.tryb === "kopiuj" ? "kopia" : "wycięte"})
            <button type="button" className="font-bold text-szary" onClick={() => ustawSchowek(null)} aria-label="Wyczyść schowek">
              ×
            </button>
          </span>
        )}
        {!zawodnik.polaczony && <span className="text-[12px] text-ostrzezenie">niepołączony z intervals.icu – plan tylko w aplikacji</span>}
        {trwa && <span className="text-[12px] text-szary">zapisuję…</span>}
        {zawodnik.polaczony && <OknoFtp zawodnikId={zawodnik.id} ftp={progi.rower?.ftp ?? null} mftp={mftp} />}
      </div>
      {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}

      <div style={WYSOKOSCI} className={`flex gap-2 ${panel === "analiza" ? "flex-col-reverse lg:flex-row" : ""}`}>
        {/* Tygodnie */}
        <div ref={przewijak} onScroll={naPrzewiniecie} className="relative h-(--kal) min-w-0 snap-y snap-proximity scroll-pt-[30px] flex-1 overflow-y-auto overscroll-contain">
          {/* Nagłówek dni tygodnia */}
          <div className="sticky top-0 z-10 hidden grid-cols-[repeat(7,minmax(0,1fr))_148px] gap-px rounded-md bg-panel text-[12px] font-semibold text-szary shadow-karta lg:grid">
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

        {panel === "analiza" && <PanelAnalizy analiza={analiza} nazwa={zawodnik.nazwa} zamknij={() => setPanel(null)} />}

        {/* Biblioteka – przeciągnij trening na dzień */}
        {panel === "biblioteka" && (
          <aside className="flex h-(--kal) w-60 shrink-0 flex-col gap-1.5 rounded-lg bg-okno p-2 shadow-karta">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold">Biblioteka</span>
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
                  className="cursor-grab rounded-md border border-ramka bg-tlo px-1.5 py-1 hover:border-glowny"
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

      {edytor && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={() => setEdytor(null)}>
          <div className="h-full w-full max-w-3xl overflow-y-auto bg-panel p-3 shadow-2xl sm:p-4" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <EdytorTreningu
              key={edytor.id ?? edytor.day ?? "nowy"}
              tytul={edytor.id ? "Edytuj trening" : "Nowy trening"}
              poczatek={edytor}
              dni={dniTygodnia(poniedzialek(edytor.day ?? dzis)).map((d) => ({ dzien: d, etykieta: `${krotkiDzien(d)} ${dataPL(d)}` }))}
              progi={progi}
              zamknij={() => setEdytor(null)}
              zapisz={async (x) => {
                const w = await zapiszTrening({ ...x, id: x.id ?? null, athlete_id: zawodnik.id, day: x.day ?? dzis });
                setStan(w);
                if (w.ok) await odswiez();
                return w;
              }}
              zapiszWBibliotece={(x) => zapiszWBibliotece({ name: x.name, sport: x.sport, description: x.description, steps: x.steps, reczne: x.reczne })}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function Tydzien({
  t,
  poprzedni,
  dzis,
  schowek,
  pokazNotatke,
  przelaczNotatke,
  otworz,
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
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 lg:h-[30px] lg:flex-nowrap rounded-t-xl px-3 py-1 text-[12px] text-white ${biezacy ? "bg-marka" : "bg-karta-planu"}`}>
        <span className="shrink-0 font-extrabold">
          Tydz. {numerTygodnia(t.pon)} · {dataPL(t.pon)} – {dataPL(dodajDni(t.pon, 6), { day: "numeric", month: "short", year: "numeric" })}
        </span>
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
        <span className="ml-auto flex shrink-0 flex-wrap gap-2.5 font-bold">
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

      <div className="grid grid-cols-1 gap-px overflow-hidden lg:h-[calc(var(--tydz)-31px)] rounded-b-xl border border-siatka bg-siatka lg:grid-cols-[repeat(7,minmax(0,1fr))_148px]">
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
              className={`group/dzien flex min-h-[56px] gap-1 p-1 lg:min-h-0 lg:flex-col lg:overflow-y-auto lg:[scrollbar-width:thin] ${d === dzis ? "bg-dzien-dzis" : d < dzis ? "bg-dzien-byly" : "bg-dzien"} ${cel === d ? "outline-2 -outline-offset-2 outline-akcent" : ""}`}
            >
              <div className="flex w-12 shrink-0 flex-col items-start gap-0.5 lg:w-auto lg:flex-row lg:items-center lg:justify-between">
                <span className={`font-mono text-[12px] font-bold ${d === dzis ? "rounded-full bg-akcent px-1.5 text-ciemny" : "text-atrament"}`}>
                  <span className="lg:hidden">{krotkiDzien(d)} </span>
                  {d.endsWith("-01") ? <b className="text-atrament">{dataPL(d, { day: "numeric", month: "short" })}</b> : dataPL(d, { day: "numeric" })}
                </span>
                <span className="flex gap-1.5 text-[11px] font-bold lg:opacity-0 lg:group-hover/dzien:opacity-100">
                  <button type="button" className="text-glowny" title="Nowy trening" onClick={() => otworz({ name: "", sport: "Ride", description: "", steps: [], day: d })}>
                    + nowy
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
                  <span key={r.id} className="truncate rounded bg-ostrzezenie-tlo px-1 py-0.5 text-[11px] font-bold text-ostrzezenie" title={r.name}>
                    START {r.priority ?? "?"} · {r.name}
                  </span>
                ))}
                {el.map((e) => (
                  <Karta
                    key={e.id}
                    e={e}
                    zawodnikId={zawodnikId}
                    otworz={() => otworz({ id: e.id, name: e.name, sport: e.sport, description: e.description, steps: e.steps, duration_secs: e.duration_secs, tss_est: e.tss_est, day: e.day })}
                    kopiuj={() => doSchowka("kopiuj", [e], e.name)}
                    wytnij={() => doSchowka("wytnij", [e], e.name)}
                    usun={() => usun(e)}
                  />
                ))}
                {inn.map((x) => (
                  <div key={x.id} className="rounded border border-dashed border-ramka bg-karta-planu px-1 py-0.5">
                    <span className="block truncate text-[14px] leading-tight font-bold">{x.name}</span>
                    <span className="flex flex-wrap items-center gap-1 font-mono text-[13px] text-szary">
                      {!x.wykonanie && (
                        <>
                          <b className="text-atrament">{hmm(x.czas)}</b>
                          {x.tss ? (
                            <>
                              · <b className="text-atrament">{liczbaPL(x.tss)}</b> TSS
                            </>
                          ) : null}
                        </>
                      )}
                      <span className={`rounded px-1 font-sans text-[11px] font-bold ${x.rodzaj === "intervals" ? "bg-blekit text-glowny" : "bg-tlo text-szary"}`}>
                        {x.rodzaj === "intervals" ? "z intervals.icu" : "poza planem"}
                      </span>
                      {x.rodzaj === "intervals" && !x.wykonanie && x.day < dzis && <b className="text-[#FF8A8A]">pominięty</b>}
                    </span>
                    {x.wykonanie && <Zrobione w={x.wykonanie} planCzas={x.rodzaj === "intervals" ? x.czas : null} planTss={x.rodzaj === "intervals" ? x.tss : null} zawodnikId={zawodnikId} />}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
        {/* Podsumowanie tygodnia */}
        <div className="grid grid-cols-3 gap-x-2 gap-y-1 bg-panel p-2 font-mono text-[12px] text-white lg:grid-cols-1 lg:content-start">
          <Wiersz e="TSS" v={`${liczbaPL(p.tssWyk)}/${liczbaPL(p.tssPlan)}`} opis="Wykonany / zaplanowany" />
          <Wiersz
            e="vs poprz."
            v={poprzedni?.podsumowanie.obciazenie ? `${znak((p.obciazenie / poprzedni.podsumowanie.obciazenie - 1) * 100)}%` : "—"}
            opis="Zmiana TSS względem poprzedniego tygodnia (wykonane + to, co zostało w planie)"
          />
          <Wiersz e="Czas" v={`${hmm(p.czasWyk)}/${hmm(p.czasPlan)}`} opis="Wykonany / zaplanowany" />
          <Wiersz e="Treningi" v={p.doWykonania ? `${p.wykonane}/${p.doWykonania}` : "—"} opis="Wykonane / zaplanowane do dziś" />
          <Wiersz e="Realizacja" v={procent(p.realizacja)} />
          <Wiersz
            e={p.prognoza ? "CTL prog." : "CTL"}
            v={p.ctl === null ? "—" : `${liczbaPL(p.ctl)}${poprzedni && poprzedni.podsumowanie.ctl !== null ? ` (${znak(p.ctl - poprzedni.podsumowanie.ctl, 1)})` : ""}`}
            opis="Fitness na koniec tygodnia, w nawiasie zmiana w tygodniu"
          />
          <Wiersz e={p.prognoza ? "TSB prog." : "TSB"} v={p.tsb === null ? "—" : znak(p.tsb)} opis="Forma na koniec tygodnia (CTL − ATL)" />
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

/** Pod treningiem: wykonanie względem planu, RPE, samopoczucie i komentarz zawodnika. */
function Zrobione({ w, planCzas, planTss, zawodnikId }: { w: Wykonanie; planCzas: number | null; planTss: number | null; zawodnikId: string }) {
  const [caly, setCaly] = useState(false);
  const kolor = w.realizacja === null || w.realizacja >= 85 ? "text-ok" : "text-ostrzezenie";
  const odczucia = [w.rpe ? `RPE ${liczbaPL(w.rpe)}` : "", w.odczucie ? (ODCZUCIA[w.odczucie] ?? "") : ""].filter(Boolean).join(" · ");
  return (
    <div className="mt-0.5 flex flex-col gap-0.5 border-t border-ramka pt-0.5 text-[12px] leading-snug">
      <Link
        href={`/trener/raport/${zawodnikId}?a=${w.id}`}
        className="flex flex-wrap gap-x-1.5 font-mono text-szary no-underline"
        title={`Otwórz raport. Wykonane / plan${w.interwaly !== null ? `; interwały w zakresie: ${procent(w.interwaly)}` : ""}`}
      >
        <b className={kolor}>{w.realizacja !== null ? procent(w.realizacja) : "✓"}</b>
        <span>
          <b className="text-atrament">{hmm(w.czas)}</b>
          {planCzas ? `/${hmm(planCzas)}` : ""}
        </span>
        {w.tss !== null && (
          <span>
            <b className="text-atrament">{liczbaPL(w.tss)}</b>
            {planTss ? `/${liczbaPL(planTss)}` : ""} TSS
          </span>
        )}
      </Link>
      {odczucia && <span className={(w.odczucie ?? 0) >= 4 || (w.rpe ?? 0) >= 9 ? "font-semibold text-ostrzezenie" : "text-szary"}>{odczucia}</span>}
      {w.komentarz && (
        <button type="button" onClick={() => setCaly(!caly)} aria-expanded={caly} title={caly ? "Zwiń" : "Pokaż cały komentarz"} className={`text-left whitespace-pre-line text-atrament italic ${caly ? "" : "line-clamp-3"}`}>
          „{w.komentarz}”
        </button>
      )}
    </div>
  );
}

function Wiersz({ e, v, opis }: { e: string; v: string; opis?: string }) {
  return (
    <span className="flex justify-between gap-1 whitespace-nowrap" title={opis}>
      <span className="text-szary">{e}</span>
      <b className="text-white">{v}</b>
    </span>
  );
}

function Karta({ e, zawodnikId, otworz, kopiuj, wytnij, usun }: { e: ElementPlanu; zawodnikId: string; otworz: () => void; kopiuj: () => void; wytnij: () => void; usun: () => void }) {
  const w = e.wykonanie;
  const kroki = parsujKroki(e.steps);
  const kadencja = kadencjaTreningu(kroki);
  const zrobiony = w && typeof w === "object" ? w : null;
  return (
    <div
      draggable
      onDragStart={(ev) => {
        ev.dataTransfer.setData("text/plan", JSON.stringify({ id: e.id, day: e.day }));
        ev.dataTransfer.effectAllowed = "copyMove";
      }}
      className="group/karta relative cursor-grab overflow-hidden rounded border border-ramka bg-karta-planu py-0.5 pr-1 pl-2.5 hover:border-glowny"
      title={`${SPORT[e.sport] ?? e.sport} – przeciągnij na inny dzień (Alt = kopia)`}
    >
      <span className="absolute top-0 bottom-0 left-0 w-1 rounded-l" style={{ background: kolorStatusu(e) }} />
      <button type="button" onClick={otworz} className="block w-full text-left">
        <span className="flex items-baseline gap-1">
          <span className="font-mono text-[11px] font-bold text-szary">{SKROT_SPORTU[e.sport] ?? ""}</span>
          <span className="truncate text-[14px] leading-tight font-bold text-atrament">{e.name}</span>
        </span>
        {!zrobiony && (
          <span className="block font-mono text-[13px] text-szary">
            <b className="text-atrament">{czas(e.duration_secs)}</b>
            {e.tss_est ? (
              <>
                {" · "}
                <b className="text-atrament">{liczbaPL(e.tss_est)}</b> TSS
              </>
            ) : e.tss_est === null && !w ? (
              <b className="text-ostrzezenie"> · wpisz TSS</b>
            ) : null}
            {kadencja && (
              <span title={e.sport === "Run" ? "Kadencja, kroki/min" : "Kadencja, obr./min"}>
                {" · "}
                {kadencjaTekst(kadencja)} {e.sport === "Run" ? "kr." : "rpm"}
              </span>
            )}
            {w === "pominięty" && <b className="text-[#FF8A8A]"> · pominięty</b>}
            {!w && e.wysylka === "zmieniony" && <b className="text-ostrzezenie"> · zmieniony</b>}
            {!w && e.wysylka === "niewysłany" && <span> · niewysłany</span>}
          </span>
        )}
        {kroki.length > 0 && <Schodki kroki={kroki} sport={e.sport} className={`mt-0.5 w-full ${zrobiony ? "h-3" : "h-5"}`} />}
      </button>
      {zrobiony && <Zrobione w={zrobiony} planCzas={e.duration_secs} planTss={e.tss_est} zawodnikId={zawodnikId} />}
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
