"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { EdytorTreningu, type Kategoria, type TreningWEdytorze } from "@/components/plan/EdytorTreningu";
import { NotatkaPodglad, SAMOPOCZUCIE } from "@/components/plan/NotatkaPodglad";
import { Schodki } from "@/components/plan/Schodki";
import { czas, czasGodz, liczbaPL, procent } from "@/lib/format-sport";
import { dataPL, dniTygodnia, dodajDni, krotkiDzien, numerTygodnia, poniedzialek, roznicaDni } from "@/lib/daty";
import { kadencjaTekst, kadencjaTreningu, parsujKroki, SPORTY } from "@/lib/plan/kroki";
import type { ProgiSportow } from "@/lib/plan/progi";
import type { ElementPlanu, TydzienKalendarza } from "@/lib/plan/kalendarz";
import { OknoFtp } from "./OknoFtp";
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
  if (w === "pominięty") return "#E04848";
  if (w && typeof w === "object") {
    if (w.realizacja === null) return "#2DB37A";
    return w.realizacja >= 85 ? "#2DB37A" : w.realizacja >= 70 ? "#F2C230" : "#F08A2C";
  }
  return e.wysylka === "wysłany" ? "#0A5A8F" : e.wysylka === "zmieniony" ? "#E8833A" : "#B9CCDA";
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
}: {
  zawodnicy: { id: string; nazwa: string; polaczony: boolean }[];
  zawodnik: { id: string; nazwa: string; polaczony: boolean };
  cel: string;
  dzis: string;
  poczatek: TydzienKalendarza[];
  biblioteka: PozycjaBiblioteki[];
  kategorie: Kategoria[];
  progi: ProgiSportow;
  mftp: { waty: number; dzien: string } | null;
}) {
  const router = useRouter();
  const [tygodnie, setTygodnie] = useState(poczatek);
  const [schowek, setSchowek] = useState<Schowek | null>(null);
  const [edytor, setEdytor] = useState<TreningWEdytorze | null>(null);
  const [pokazBiblioteke, setPokazBiblioteke] = useState(false);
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
        el.scrollTop = t.offsetTop - 22;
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

  // Tydzień na górze ekranu (miesiąc w nagłówku, nawigacja)
  const naPrzewiniecie = () => {
    const el = przewijak.current;
    if (!el) return;
    let akt = tygodnie[0]?.pon;
    for (const t of el.querySelectorAll<HTMLElement>("[data-tydzien]")) {
      if (t.offsetTop - 30 <= el.scrollTop) akt = t.dataset.tydzien!;
    }
    if (akt && akt !== widocznyTydzien) setWidocznyTydzien(akt);
  };

  const idzDo = async (dzien: string) => {
    const pon = poniedzialek(dzien);
    const el = przewijak.current;
    const t = el?.querySelector<HTMLElement>(`[data-tydzien="${pon}"]`);
    if (el && t) {
      el.scrollTo({ top: t.offsetTop - 22, behavior: "smooth" });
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
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-white p-1.5 shadow-[0_2px_10px_rgba(10,42,66,0.06)]">
        <select
          className="pole w-auto min-w-44 py-1.5 font-bold"
          value={zawodnik.id}
          onChange={(e) => router.push(`/trener/kalendarz?z=${e.target.value}&w=${widocznyTydzien}`)}
          aria-label="Zawodnik"
        >
          {zawodnicy.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nazwa}
            </option>
          ))}
        </select>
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
          <button type="button" className="przycisk-jasny min-h-8 px-2.5" onClick={() => idzDo(dzis)}>
            Dziś
          </button>
        </div>
        <button type="button" className={`min-h-8 px-2.5 ${pokazBiblioteke ? "przycisk" : "przycisk-jasny"}`} onClick={() => setPokazBiblioteke(!pokazBiblioteke)}>
          Biblioteka
        </button>
        <Link href="/trener/biblioteka" className="text-[12px] font-bold">
          zarządzaj biblioteką
        </Link>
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

      <div className="flex gap-2">
        {/* Tygodnie */}
        <div ref={przewijak} onScroll={naPrzewiniecie} className="relative h-[calc(100dvh-170px)] min-h-[420px] min-w-0 flex-1 overflow-y-auto overscroll-contain">
          {/* Nagłówek dni tygodnia */}
          <div className="sticky top-0 z-10 hidden grid-cols-[repeat(7,minmax(0,1fr))_136px] gap-px rounded-md bg-atrament font-mono text-[11px] font-semibold tracking-[0.08em] text-white uppercase lg:grid">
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
            {tygodnie.map((t) => (
              <Tydzien
                key={t.pon}
                t={t}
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

        {/* Biblioteka – przeciągnij trening na dzień */}
        {pokazBiblioteke && (
          <aside className="flex h-[calc(100dvh-170px)] min-h-[420px] w-60 shrink-0 flex-col gap-1.5 rounded-lg bg-white p-2 shadow-[0_2px_10px_rgba(10,42,66,0.06)]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold">Biblioteka</span>
              <button type="button" className="text-szary" onClick={() => setPokazBiblioteke(false)} aria-label="Zamknij">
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
                  className="cursor-grab rounded-md border border-ramka bg-white px-1.5 py-1 hover:border-glowny"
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
        <div className="fixed inset-0 z-50 flex justify-end bg-atrament/30" onClick={() => setEdytor(null)}>
          <div className="h-full w-full max-w-3xl overflow-y-auto bg-white p-3 shadow-2xl sm:p-4" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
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
    <div data-tydzien={t.pon} className="flex flex-col gap-px">
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-t-lg px-2 py-1 text-[12px] text-white ${biezacy ? "bg-glowny" : "bg-atrament"}`}>
        <span className="font-extrabold">
          Tydz. {numerTygodnia(t.pon)} · {dataPL(t.pon)} – {dataPL(dodajDni(t.pon, 6), { day: "numeric", month: "short", year: "numeric" })}
        </span>
        {t.notatka ? (
          <button type="button" className="font-bold text-akcent" onClick={przelaczNotatke}>
            notatka {t.notatka.wellbeing}/5 · {SAMOPOCZUCIE[t.notatka.wellbeing]} {pokazNotatke ? "▴" : "▾"}
          </button>
        ) : t.pon < poniedzialek(dzis) ? (
          <span className="text-[#F5B98A]">brak notatki</span>
        ) : null}
        <span className="ml-auto flex flex-wrap gap-2.5 font-bold">
          <button type="button" className="text-[#BFE6F8] hover:text-white" onClick={() => doSchowka("kopiuj", t.elementy, `tydz. ${numerTygodnia(t.pon)}`)}>
            kopiuj tydz.
          </button>
          <button type="button" className="text-[#BFE6F8] hover:text-white" onClick={() => doSchowka("wytnij", t.elementy, `tydz. ${numerTygodnia(t.pon)}`)}>
            wytnij tydz.
          </button>
          {schowek && (
            <button type="button" className="text-akcent" onClick={() => wklejTu(t.pon)}>
              wklej od pon.
            </button>
          )}
          <button type="button" className={doWyslania ? "rounded bg-akcent px-1.5 text-[#04121F]" : "text-[#7F9BB0]"} disabled={!doWyslania} onClick={wyslij}>
            wyślij do intervals.icu ({doWyslania})
          </button>
        </span>
      </div>
      {pokazNotatke && t.notatka && <NotatkaPodglad notatka={t.notatka} tytul={`Notatka – tydz. ${numerTygodnia(t.pon)}`} />}

      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-b-lg border border-atrament bg-szary-jasny lg:grid-cols-[repeat(7,minmax(0,1fr))_136px]">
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
              className={`group/dzien flex min-h-[56px] gap-1 p-1 lg:min-h-[calc((100dvh_-_170px)/3_-_44px)] lg:flex-col ${d === dzis ? "bg-[#E3F5FD]" : d < dzis ? "bg-[#F1F5F8]" : "bg-white"} ${cel === d ? "outline-2 -outline-offset-2 outline-akcent" : ""}`}
            >
              <div className="flex w-12 shrink-0 flex-col items-start gap-0.5 lg:w-auto lg:flex-row lg:items-center lg:justify-between">
                <span className={`font-mono text-[12px] font-bold ${d === dzis ? "rounded bg-akcent px-1 text-[#04121F]" : "text-atrament"}`}>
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
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                {zaw.map((r) => (
                  <span key={r.id} className="truncate rounded bg-ostrzezenie-tlo px-1 py-0.5 text-[11px] font-bold text-ostrzezenie" title={r.name}>
                    START {r.priority ?? "?"} · {r.name}
                  </span>
                ))}
                {el.map((e) => (
                  <Karta
                    key={e.id}
                    e={e}
                    otworz={() => otworz({ id: e.id, name: e.name, sport: e.sport, description: e.description, steps: e.steps, duration_secs: e.duration_secs, tss_est: e.tss_est, day: e.day })}
                    kopiuj={() => doSchowka("kopiuj", [e], e.name)}
                    wytnij={() => doSchowka("wytnij", [e], e.name)}
                    usun={() => usun(e)}
                  />
                ))}
                {inn.map((x) => (
                  <div key={x.id} className="rounded border border-dashed border-ramka bg-white px-1 py-0.5">
                    <span className="block truncate text-[14px] leading-tight font-bold">{x.name}</span>
                    <span className="flex flex-wrap items-center gap-1 font-mono text-[13px] text-szary">
                      <b className="text-atrament">{czas(x.czas)}</b>
                      {x.tss ? (
                        <>
                          · <b className="text-atrament">{liczbaPL(x.tss)}</b> TSS
                        </>
                      ) : null}
                      {x.rodzaj === "intervals" ? (
                        <span className="rounded bg-blekit px-1 font-sans font-bold text-glowny">z intervals.icu</span>
                      ) : (
                        <Link href={`/trener/raport/${zawodnikId}?a=${x.aktywnosc}`} className="rounded bg-tlo px-1 font-sans font-bold text-szary no-underline">
                          poza planem
                        </Link>
                      )}
                      {x.realizacja !== null && <span className="font-bold text-ok">{x.realizacja >= 0 ? procent(x.realizacja) : "✓"}</span>}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
        {/* Podsumowanie tygodnia */}
        <div className="grid grid-cols-3 gap-x-2 gap-y-1 bg-atrament p-2 font-mono text-[12px] text-white lg:grid-cols-1 lg:content-start">
          <Wiersz e="TSS" v={`${liczbaPL(p.tssWyk)}/${liczbaPL(p.tssPlan)}`} />
          <Wiersz e="czas" v={`${czasGodz(p.czasWyk).replace(" h", "")}/${czasGodz(p.czasPlan).replace(" h", "")}`} />
          <Wiersz e="trening." v={p.doWykonania ? `${p.wykonane}/${p.doWykonania}` : "—"} />
          <Wiersz e="realiz." v={procent(p.realizacja)} />
          <Wiersz e={p.ctlPrognoza ? "CTL prog." : "CTL"} v={p.ctl === null ? "—" : liczbaPL(p.ctl)} />
        </div>
      </div>
    </div>
  );
}

function Wiersz({ e, v }: { e: string; v: string }) {
  return (
    <span className="flex justify-between gap-1">
      <span className="text-[#9FB8CC] uppercase">{e}</span>
      <b className="text-white">{v}</b>
    </span>
  );
}

function Karta({ e, otworz, kopiuj, wytnij, usun }: { e: ElementPlanu; otworz: () => void; kopiuj: () => void; wytnij: () => void; usun: () => void }) {
  const w = e.wykonanie;
  const kroki = parsujKroki(e.steps);
  const kadencja = kadencjaTreningu(kroki);
  return (
    <div
      draggable
      onDragStart={(ev) => {
        ev.dataTransfer.setData("text/plan", JSON.stringify({ id: e.id, day: e.day }));
        ev.dataTransfer.effectAllowed = "copyMove";
      }}
      className="group/karta relative cursor-grab rounded border border-szary-jasny bg-white py-0.5 pr-1 pl-2 shadow-[0_1px_2px_rgba(10,42,66,0.08)] hover:border-glowny"
      title={`${SPORT[e.sport] ?? e.sport} – przeciągnij na inny dzień (Alt = kopia)`}
    >
      <span className="absolute top-0 bottom-0 left-0 w-1 rounded-l" style={{ background: kolorStatusu(e) }} />
      <button type="button" onClick={otworz} className="block w-full text-left">
        <span className="flex items-baseline gap-1">
          <span className="font-mono text-[11px] font-bold text-szary">{SKROT_SPORTU[e.sport] ?? ""}</span>
          <span className="truncate text-[14px] leading-tight font-bold text-atrament">{e.name}</span>
        </span>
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
          {w && typeof w === "object" && <b className="text-ok"> · {w.realizacja !== null ? procent(w.realizacja) : "✓"}</b>}
          {w === "pominięty" && <b className="text-[#E04848]"> · pominięty</b>}
          {!w && e.wysylka === "zmieniony" && <b className="text-ostrzezenie"> · zmieniony</b>}
          {!w && e.wysylka === "niewysłany" && <span> · niewysłany</span>}
        </span>
        {kroki.length > 0 && <Schodki kroki={kroki} sport={e.sport} className="mt-0.5 h-5 w-full" />}
      </button>
      <span className="absolute top-0.5 right-0.5 hidden gap-1 rounded bg-white/95 px-0.5 text-[11px] font-bold group-hover/karta:flex">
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
