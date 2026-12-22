"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { KsztaltOdcinka, skalaWykresu } from "./Schodki";
import { jednostkaCelu, procentyZWartosci, progCelu, przeliczProcent, zakresWartosci, type Progi } from "@/lib/plan/progi";
import { celeSportu, glownyCel, jednostkaKadencji, kadencjaTekst, KOLORY_STREF, NAZWY_STREF, odcinki, opisKroku, tekstNaKadencje, zmienCele, type Blok, type Element, type Krok, type RodzajCelu } from "@/lib/plan/kroki";

// Edytor treningu „na schodkach” (jak w TrainingPeaks): klocki z palety, przeciąganie góry
// schodka (intensywność) i prawej krawędzi (czas), dokładne wartości w panelu pod wykresem.

type Zaznaczenie = { e: number; k: number | null } | null;

const KLOCKI: { id: string; nazwa: string; kolor: string; tworz: () => Element }[] = [
  {
    id: "rozgrzewka",
    nazwa: "Rozgrzewka",
    kolor: "#7CC8F0",
    tworz: () => ({ typ: "krok", czas: 600, cel: { rodzaj: "power", od: 50, do: 75 }, rampa: true, opis: "Rozgrzewka" }),
  },
  { id: "praca", nazwa: "Praca", kolor: "#F08A2C", tworz: () => ({ typ: "krok", czas: 300, cel: { rodzaj: "power", od: 100, do: 100 }, opis: "" }) },
  { id: "odpoczynek", nazwa: "Odpoczynek", kolor: "#7CC8F0", tworz: () => ({ typ: "krok", czas: 180, cel: { rodzaj: "power", od: 55, do: 55 }, opis: "" }) },
  { id: "staly", nazwa: "Tlen", kolor: "#2DB37A", tworz: () => ({ typ: "krok", czas: 1200, cel: { rodzaj: "power", od: 70, do: 70 }, opis: "" }) },
  {
    id: "powtorzenia",
    nazwa: "Powtórzenia",
    kolor: "#E03A3A",
    tworz: () => ({
      typ: "blok",
      powtorzenia: 4,
      kroki: [
        { typ: "krok", czas: 240, cel: { rodzaj: "power", od: 105, do: 105 }, opis: "" },
        { typ: "krok", czas: 240, cel: { rodzaj: "power", od: 55, do: 55 }, opis: "" },
      ],
    }),
  },
  {
    id: "schlodzenie",
    nazwa: "Schłodzenie",
    kolor: "#7CC8F0",
    tworz: () => ({ typ: "krok", czas: 600, cel: { rodzaj: "power", od: 65, do: 45 }, rampa: true, opis: "Schłodzenie" }),
  },
];

const NAZWA_STEROWANIA: Record<RodzajCelu, string> = { power: "Moc", hr: "Tętno", pace: "Tempo" };
const JEDNOSTKA: Record<RodzajCelu, string> = { power: "% FTP", hr: "% LTHR", pace: "% tempa" };

function naMetr(sport?: string) {
  return sport === "Swim" ? 1.9 : sport === "Run" ? 0.3 : 0.12;
}

function przyciagnijCzas(s: number): number {
  const krok = s < 120 ? 5 : s < 600 ? 15 : s < 1800 ? 30 : 60;
  return Math.max(5, Math.round(s / krok) * krok);
}

export function czasNaTekst(s: number | null | undefined): string {
  if (!s) return "";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sek = s % 60;
  if (h) return `${h}:${String(m).padStart(2, "0")}:${String(sek).padStart(2, "0")}`;
  return `${m}:${String(sek).padStart(2, "0")}`;
}

/** „10” = 10 min, „4:30” = 4 min 30 s, „1:15:00” = 1 h 15 min. */
export function tekstNaCzas(t: string): number | null {
  const cz = t.trim().replace(",", ".").split(":").map(Number);
  if (!cz.length || cz.some((x) => !Number.isFinite(x) || x < 0)) return null;
  const s = cz.length === 1 ? cz[0] * 60 : cz.length === 2 ? cz[0] * 60 + cz[1] : cz[0] * 3600 + cz[1] * 60 + cz[2];
  return s > 0 ? Math.round(s) : null;
}

export function EdytorSchodkow({
  kroki,
  zmien,
  sport,
  progi,
}: {
  kroki: Element[];
  zmien: (k: Element[]) => void;
  sport?: string;
  progi?: Progi;
}) {
  const [zazn, setZazn] = useState<Zaznaczenie>(kroki.length ? { e: 0, k: kroki[0].typ === "blok" ? 0 : null } : null);
  const ramka = useRef<HTMLDivElement>(null);
  const przeciaganie = useRef<{
    tryb: "gora" | "prawo";
    x: number;
    y: number;
    sel: { e: number; k: number | null };
    krok: Krok;
    suma: number;
    skala: number;
    pxW: number;
    pxH: number;
    wielokrotnosc: number;
  } | null>(null);
  const [skalaStala, setSkalaStala] = useState<{ suma: number; skala: number } | null>(null);
  // Czym sterujemy: wybór trenera, inaczej to, co już jest w krokach, inaczej domyślne dla sportu
  const cele = celeSportu(sport);
  const [wybranyCel, setWybranyCel] = useState<RodzajCelu | null>(null);
  const rodzajDomyslny: RodzajCelu = (wybranyCel && cele.includes(wybranyCel) ? wybranyCel : glownyCel(kroki)) ?? cele[0];

  const o = useMemo(() => odcinki(kroki, sport), [kroki, sport]);
  const sumaBiez = Math.max(60, o.reduce((s, x) => s + x.dlugosc, 0));
  const suma = skalaStala?.suma ?? sumaBiez;
  const skala = skalaStala?.skala ?? skalaWykresu(o);
  const W = 1000;
  const H = 200;

  // Zaznaczenie poza zakresem po usunięciu
  useEffect(() => {
    if (zazn && !kroki[zazn.e]) setZazn(kroki.length ? { e: kroki.length - 1, k: null } : null);
  }, [kroki, zazn]);

  const pobierz = (sel: Zaznaczenie): Krok | null => {
    if (!sel) return null;
    const e = kroki[sel.e];
    if (!e) return null;
    return e.typ === "blok" ? (sel.k !== null ? (e.kroki[sel.k] ?? null) : null) : e;
  };
  const ustawKrok = (sel: { e: number; k: number | null }, nowy: Krok) =>
    zmien(
      kroki.map((e, i) => {
        if (i !== sel.e) return e;
        if (e.typ === "blok") return sel.k === null ? e : { ...e, kroki: e.kroki.map((x, j) => (j === sel.k ? nowy : x)) };
        return nowy;
      })
    );

  const wstaw = (el: Element, poIndeksie: number) => {
    const n = [...kroki];
    n.splice(poIndeksie, 0, el);
    zmien(n);
    setZazn({ e: poIndeksie, k: el.typ === "blok" ? 0 : null });
  };
  const dodajKlocek = (id: string, gdzie?: number) => {
    const k = KLOCKI.find((x) => x.id === id);
    if (!k) return;
    wstaw(zmienCele([k.tworz()], rodzajDomyslny)[0], gdzie ?? (zazn ? zazn.e + 1 : kroki.length));
  };

  // Przeciąganie uchwytów
  const start = (ev: React.PointerEvent, tryb: "gora" | "prawo", sel: { e: number; k: number | null }, wielokrotnosc: number) => {
    ev.preventDefault();
    ev.stopPropagation();
    const krok = pobierz(sel);
    const r = ramka.current?.getBoundingClientRect();
    if (!krok || !r) return;
    setZazn(sel);
    przeciaganie.current = { tryb, x: ev.clientX, y: ev.clientY, sel, krok, suma, skala, pxW: r.width, pxH: r.height, wielokrotnosc };
    setSkalaStala({ suma, skala });
    (ev.currentTarget as SVGElement).setPointerCapture?.(ev.pointerId);
  };
  const ruch = (ev: React.PointerEvent) => {
    const p = przeciaganie.current;
    if (!p) return;
    const k = p.krok;
    if (p.tryb === "gora") {
      const d = Math.round((-(ev.clientY - p.y) / p.pxH) * p.skala);
      if (!k.cel) {
        const bazowy = przeliczProcent(45, "power", rodzajDomyslny);
        ustawKrok(p.sel, { ...k, cel: { rodzaj: rodzajDomyslny, od: Math.max(1, bazowy + d), do: Math.max(1, bazowy + d) } });
      } else {
        const sz = ev.shiftKey && k.rampa; // z Shift przy rampie zmienia tylko koniec
        ustawKrok(p.sel, {
          ...k,
          cel: { ...k.cel, od: sz ? k.cel.od : Math.min(250, Math.max(1, k.cel.od + d)), do: Math.min(250, Math.max(1, k.cel.do + d)) },
        });
      }
    } else {
      // przy powtórzeniach jeden krok szablonu zmienia N słupków
      const ds = (((ev.clientX - p.x) / p.pxW) * p.suma) / p.wielokrotnosc;
      if (k.czas) ustawKrok(p.sel, { ...k, czas: przyciagnijCzas(k.czas + ds) });
      else if (k.dystans) ustawKrok(p.sel, { ...k, dystans: Math.max(25, Math.round((k.dystans + ds / naMetr(sport)) / 25) * 25) });
    }
  };
  const koniec = () => {
    przeciaganie.current = null;
    setSkalaStala(null);
  };

  // Upuszczenie klocka z palety na wykres → wstaw w miejscu kursora
  const upusc = (ev: React.DragEvent) => {
    const id = ev.dataTransfer.getData("text/klocek");
    if (!id) return;
    ev.preventDefault();
    const r = ramka.current?.getBoundingClientRect();
    if (!r) return dodajKlocek(id);
    const t = ((ev.clientX - r.left) / r.width) * suma;
    const trafiony = o.find((x) => t >= x.start && t < x.start + x.dlugosc);
    if (!trafiony) return dodajKlocek(id, kroki.length);
    const el = o.filter((x) => x.element === trafiony.element);
    const srodek = (el[0].start + el.at(-1)!.start + el.at(-1)!.dlugosc) / 2;
    dodajKlocek(id, t < srodek ? trafiony.element : trafiony.element + 1);
  };

  const bloki = kroki
    .map((e, i) => ({ e, i, s: o.filter((x) => x.element === i) }))
    .filter((b) => b.e.typ === "blok" && b.s.length);
  const krokZazn = pobierz(zazn);
  const elZazn = zazn ? kroki[zazn.e] : null;
  const wielokrotnosc = (e: number) => {
    const x = kroki[e];
    return x?.typ === "blok" ? x.powtorzenia : 1;
  };
  const linie = [50, 75, 100, 125, 150, 200].filter((l) => l < skala);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <span className="font-bold">Planuj na:</span>
        <div className="flex gap-0.5 rounded-md bg-tlo p-0.5 font-bold" role="group" aria-label="Planuj na">
          {cele.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={rodzajDomyslny === r}
              className={`rounded px-2.5 py-1 ${rodzajDomyslny === r ? "bg-wybrany text-white" : ""}`}
              onClick={() => {
                setWybranyCel(r);
                zmien(zmienCele(kroki, r));
              }}
            >
              {NAZWA_STEROWANIA[r]}
            </button>
          ))}
        </div>
        <span className="text-szary">
          {!progi
            ? `Cele w ${JEDNOSTKA[rodzajDomyslny]} – wartości zawodnika zobaczysz w kalendarzu.`
            : progCelu(rodzajDomyslny, progi)
              ? `Próg zawodnika: ${zakresWartosci(rodzajDomyslny, 100, 100, progCelu(rodzajDomyslny, progi)!, sport)} ${jednostkaCelu(rodzajDomyslny, sport)}`
              : ""}
        </span>
      </div>
      {progi && !progCelu(rodzajDomyslny, progi) && (
        <p className="m-0 rounded-md bg-ostrzezenie-tlo px-2.5 py-1.5 text-[12px] text-ostrzezenie">
          Brak progu zawodnika ({rodzajDomyslny === "pace" ? "tempo progowe" : rodzajDomyslny === "hr" ? "tętno progowe" : "FTP"}) dla tego sportu. Ustaw go w profilu zawodnika („Progi i strefy”), inaczej
          zegarek nie przeliczy celu.
        </p>
      )}

      {/* Paleta klocków */}
      <div className="flex flex-wrap items-center gap-1">
        {KLOCKI.map((k) => (
          <button
            key={k.id}
            type="button"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("text/klocek", k.id);
              e.dataTransfer.effectAllowed = "copy";
            }}
            onClick={() => dodajKlocek(k.id)}
            className="inline-flex cursor-grab items-center gap-1.5 rounded-md border border-ramka bg-tlo px-2 py-1 text-[12px] font-semibold hover:border-glowny"
            title="Kliknij (wstawi za zaznaczonym) albo przeciągnij na wykres"
          >
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: k.kolor }} />
            {k.nazwa}
          </button>
        ))}
      </div>

      {/* Wykres */}
      <div className="relative pl-9">
        <div className="pointer-events-none absolute top-0 bottom-0 left-0 w-8">
          {linie.map((l) => (
            <span key={l} className="absolute right-1 -translate-y-1/2 font-mono text-[10px] text-szary" style={{ top: `${(1 - l / skala) * 100}%` }}>
              {l}%
            </span>
          ))}
        </div>
        <div
          ref={ramka}
          className="relative h-44 rounded-md border border-ramka bg-tlo-pole sm:h-52"
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("text/klocek")) e.preventDefault();
          }}
          onDrop={upusc}
        >
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="h-full w-full touch-none select-none"
            onPointerMove={ruch}
            onPointerUp={koniec}
            onPointerCancel={koniec}
          >
            {linie.map((l) => (
              <line key={l} x1={0} x2={W} y1={H - (l / skala) * H} y2={H - (l / skala) * H} stroke={l === 100 ? "var(--color-atrament)" : "var(--color-ramka)"} strokeWidth={l === 100 ? 1 : 0.7} strokeDasharray={l === 100 ? "4 3" : undefined} vectorEffect="non-scaling-stroke" />
            ))}
            {bloki.map(({ i, s }) => {
              const x0 = (s[0].start / suma) * W;
              const x1 = ((s.at(-1)!.start + s.at(-1)!.dlugosc) / suma) * W;
              return <rect key={`b${i}`} x={x0} y={0} width={x1 - x0} height={H} fill="#17B7EC" opacity={zazn?.e === i ? 0.3 : 0.16} />;
            })}
            {o.map((x, n) => {
              const sel = { e: x.element, k: x.krok };
              const zaz = zazn?.e === x.element && (zazn.k === x.krok || (x.krok === null && zazn.k === null));
              const xx = (x.start / suma) * W;
              const ww = (x.dlugosc / suma) * W;
              const yTop = H - (Math.min(x.rampa ? Math.max(x.od, x.do) : x.srodek, skala) / skala) * H;
              return (
                <g key={n} className="cursor-pointer" onPointerDown={(e) => { e.preventDefault(); setZazn(sel); }}>
                  <KsztaltOdcinka o={x} x={xx} w={ww} h={H} skala={skala} zaznaczony={!!zaz} />
                  {/* uchwyt góry: intensywność */}
                  <rect x={xx} y={yTop - 7} width={ww} height={14} fill="transparent" className="cursor-ns-resize" onPointerDown={(e) => start(e, "gora", sel, wielokrotnosc(x.element))} />
                  {/* uchwyt prawej krawędzi: czas */}
                  <rect x={xx + ww - Math.min(14, ww / 3)} y={yTop} width={Math.min(14, ww / 3)} height={H - yTop} fill="transparent" className="cursor-ew-resize" onPointerDown={(e) => start(e, "prawo", sel, wielokrotnosc(x.element))} />
                </g>
              );
            })}
          </svg>
          {bloki.map(({ e, i, s }) => (
            <span key={`l${i}`} className="pointer-events-none absolute top-1 font-mono text-[10px] font-bold text-glowny" style={{ left: `calc(${(s[0].start / suma) * 100}% + 3px)` }}>
              {(e as Blok).powtorzenia}×
            </span>
          ))}
          {!kroki.length && (
            <span className="absolute inset-0 grid place-items-center text-sm text-szary">Kliknij albo przeciągnij klocek z palety</span>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-szary">
        {NAZWY_STREF.map((n, i) => (
          <span key={n} className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: KOLORY_STREF[i] }} />
            {n}
          </span>
        ))}
      </div>
      <p className="m-0 text-[11px] text-szary">
        Ciągnij górę schodka – intensywność, prawą krawędź – czas (przy rampie z Shift zmieniasz tylko koniec). Klik – zaznacz i popraw dokładnie poniżej.
      </p>

      {/* Panel zaznaczonego elementu */}
      {zazn && elZazn && (
        <div className="flex flex-col gap-2 rounded-md border border-ramka bg-tlo p-2">
          {elZazn.typ === "blok" && (
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className="font-bold">Blok powtórzeń</span>
              <label className="flex items-center gap-1">
                <input
                  className="pole w-14 py-1"
                  inputMode="numeric"
                  value={elZazn.powtorzenia}
                  onChange={(e) =>
                    zmien(kroki.map((x, i) => (i === zazn.e && x.typ === "blok" ? { ...x, powtorzenia: Math.min(50, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)) } : x)))
                  }
                />
                ×
              </label>
              <span className="text-szary">krok w bloku:</span>
              {elZazn.kroki.map((_, j) => (
                <button key={j} type="button" onClick={() => setZazn({ e: zazn.e, k: j })} className={`rounded px-2 py-0.5 font-bold ${zazn.k === j ? "bg-wybrany text-white" : "bg-tlo"}`}>
                  {j + 1}
                </button>
              ))}
              <button
                type="button"
                className="font-bold text-glowny"
                onClick={() => {
                  zmien(kroki.map((x, i) => (i === zazn.e && x.typ === "blok" ? { ...x, kroki: [...x.kroki, { typ: "krok", czas: 120, cel: celTlenowy(rodzajDomyslny), opis: "" }] } : x)));
                  setZazn({ e: zazn.e, k: elZazn.kroki.length });
                }}
              >
                + krok w bloku
              </button>
              {zazn.k !== null && elZazn.kroki.length > 1 && (
                <button
                  type="button"
                  className="font-bold text-ostrzezenie"
                  onClick={() => {
                    zmien(kroki.map((x, i) => (i === zazn.e && x.typ === "blok" ? { ...x, kroki: x.kroki.filter((_, j) => j !== zazn.k) } : x)));
                    setZazn({ e: zazn.e, k: 0 });
                  }}
                >
                  usuń krok z bloku
                </button>
              )}
            </div>
          )}
          {krokZazn && <PanelKroku krok={krokZazn} zmien={(k) => ustawKrok(zazn, k)} progi={progi} sport={sport} />}
          <div className="flex flex-wrap gap-3 text-[12px] font-bold">
            <button type="button" className="text-glowny" disabled={zazn.e === 0} onClick={() => { const n = [...kroki]; [n[zazn.e - 1], n[zazn.e]] = [n[zazn.e], n[zazn.e - 1]]; zmien(n); setZazn({ ...zazn, e: zazn.e - 1 }); }}>
              ← w lewo
            </button>
            <button type="button" className="text-glowny" disabled={zazn.e >= kroki.length - 1} onClick={() => { const n = [...kroki]; [n[zazn.e + 1], n[zazn.e]] = [n[zazn.e], n[zazn.e + 1]]; zmien(n); setZazn({ ...zazn, e: zazn.e + 1 }); }}>
              w prawo →
            </button>
            <button type="button" className="text-glowny" onClick={() => wstaw(structuredClone(elZazn), zazn.e + 1)}>
              duplikuj
            </button>
            {elZazn.typ === "krok" && (
              <button
                type="button"
                className="text-glowny"
                onClick={() => {
                  zmien(kroki.map((x, i) => (i === zazn.e && x.typ === "krok" ? { typ: "blok", powtorzenia: 3, kroki: [x] } : x)));
                  setZazn({ e: zazn.e, k: 0 });
                }}
              >
                zrób powtórzenia
              </button>
            )}
            <button
              type="button"
              className="ml-auto text-ostrzezenie"
              onClick={() => {
                zmien(kroki.filter((_, i) => i !== zazn.e));
                setZazn(null);
              }}
            >
              usuń {elZazn.typ === "blok" ? "blok" : "krok"}
            </button>
          </div>
        </div>
      )}

      {/* Lista kroków (kompaktowa) */}
      {kroki.length > 0 && (
        <ol className="m-0 flex list-none flex-col gap-px p-0 text-[12px]">
          {kroki.map((e, i) =>
            e.typ === "blok" ? (
              <li key={i} className="rounded-md bg-blekit/60 px-2 py-1">
                <button type="button" className="font-bold" onClick={() => setZazn({ e: i, k: 0 })}>
                  {e.powtorzenia}×
                </button>
                {e.kroki.map((k, j) => (
                  <button key={j} type="button" onClick={() => setZazn({ e: i, k: j })} className={`block w-full pl-4 text-left ${zazn?.e === i && zazn.k === j ? "font-bold text-glowny" : ""}`}>
                    {opisKroku(k, progi, sport)}
                  </button>
                ))}
              </li>
            ) : (
              <li key={i}>
                <button type="button" onClick={() => setZazn({ e: i, k: null })} className={`w-full rounded-md px-2 py-1 text-left hover:bg-tlo ${zazn?.e === i ? "bg-tlo font-bold text-glowny" : ""}`}>
                  {opisKroku(e, progi, sport)}
                </button>
              </li>
            )
          )}
        </ol>
      )}
    </div>
  );
}

const celTlenowy = (r: RodzajCelu) => (zmienCele([{ typ: "krok", czas: 60, cel: { rodzaj: "power", od: 60, do: 60 } }], r)[0] as Krok).cel;

function zmianaRodzaju(krok: Krok, r: RodzajCelu | ""): Partial<Krok> {
  if (!r) return { cel: null, rampa: false };
  if (!krok.cel) return { cel: celTlenowy(r), rampa: false };
  const k = zmienCele([krok], r)[0] as Krok;
  return { cel: k.cel, rampa: k.rampa };
}

function PanelKroku({ krok, zmien, progi, sport }: { krok: Krok; zmien: (k: Krok) => void; progi?: Progi; sport?: string }) {
  const naDystans = !krok.czas && !!krok.dystans;
  const cel = krok.cel;
  const tryb: "wartosc" | "zakres" | "rampa" = !cel ? "wartosc" : krok.rampa ? "rampa" : cel.od === cel.do ? "wartosc" : "zakres";
  const ust = (od: number, doo: number) => cel && zmien({ ...krok, cel: { ...cel, od, do: doo } });
  const liczba = (v: string) => Math.min(250, Number(v.replace(/\D/g, "")) || 0);
  const prog = cel ? progCelu(cel.rodzaj, progi) : null;
  const wartosci = cel && prog ? zakresWartosci(cel.rodzaj, cel.od, cel.do, prog, sport, krok.rampa ? "→" : "–") : "";

  return (
    <div className="grid grid-cols-2 gap-2 text-[12px] sm:grid-cols-3">
      <label className="col-span-2 flex flex-col gap-0.5 sm:col-span-1">
        <span className="etykieta">Opis kroku</span>
        <input className="pole py-1.5" value={krok.opis ?? ""} maxLength={80} onChange={(e) => zmien({ ...krok, opis: e.target.value })} placeholder="np. pod górę, w siodle" />
      </label>
      <label className="flex flex-col gap-0.5">
        <span className="etykieta">Miara</span>
        <select
          className="pole py-1.5"
          value={naDystans ? "d" : "c"}
          onChange={(e) => zmien(e.target.value === "d" ? { ...krok, czas: null, dystans: krok.dystans ?? 400 } : { ...krok, dystans: null, czas: krok.czas ?? 300 })}
        >
          <option value="c">czas</option>
          <option value="d">dystans (m)</option>
        </select>
      </label>
      <label className="flex flex-col gap-0.5">
        <span className="etykieta">{naDystans ? "Metry" : "Czas (mm:ss)"}</span>
        {naDystans ? (
          <input className="pole py-1.5" inputMode="numeric" value={krok.dystans ?? ""} onChange={(e) => zmien({ ...krok, dystans: Number(e.target.value.replace(/\D/g, "")) || null })} />
        ) : (
          <input
            key={krok.czas ?? 0}
            className="pole py-1.5"
            defaultValue={czasNaTekst(krok.czas)}
            onBlur={(e) => {
              const s = tekstNaCzas(e.target.value);
              if (s) zmien({ ...krok, czas: s });
              else e.target.value = czasNaTekst(krok.czas);
            }}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        )}
      </label>
      {sport !== "Swim" && (
        <label className="col-span-2 flex flex-col gap-0.5 sm:col-span-1">
          <span className="etykieta">Kadencja ({jednostkaKadencji(sport)})</span>
          <input
            key={kadencjaTekst(krok.kadencja)}
            className="pole py-1.5"
            defaultValue={kadencjaTekst(krok.kadencja)}
            placeholder={sport === "Run" ? "np. 170–180, puste = bez celu" : "np. 85–95, puste = bez celu"}
            onBlur={(e) => {
              const t = e.target.value.trim();
              const k = tekstNaKadencje(t);
              if (t && !k) e.target.value = kadencjaTekst(krok.kadencja);
              else if (kadencjaTekst(k) !== kadencjaTekst(krok.kadencja)) zmien({ ...krok, kadencja: k });
            }}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </label>
      )}
      <div className="col-span-2 flex flex-col gap-0.5">
        <span className="etykieta">Cel</span>
        <div className="flex flex-wrap items-center gap-1">
          <select
            className="pole w-auto py-1.5"
            value={cel?.rodzaj ?? ""}
            onChange={(e) => zmien({ ...krok, ...zmianaRodzaju(krok, e.target.value as RodzajCelu | "") })}
          >
            <option value="power">% FTP</option>
            <option value="hr">% LTHR</option>
            <option value="pace">% tempa</option>
            <option value="">bez celu</option>
          </select>
          {cel && (
            <select
              className="pole w-auto py-1.5"
              value={tryb}
              onChange={(e) => {
                const t = e.target.value;
                if (t === "wartosc") zmien({ ...krok, rampa: false, cel: { ...cel, od: Math.round((cel.od + cel.do) / 2), do: Math.round((cel.od + cel.do) / 2) } });
                else if (t === "zakres") zmien({ ...krok, rampa: false, cel: { ...cel, od: Math.min(cel.od, cel.do), do: Math.max(cel.od, cel.do) + (cel.od === cel.do ? 5 : 0) } });
                else zmien({ ...krok, rampa: true, cel: { ...cel, do: cel.od === cel.do ? cel.od + 20 : cel.do } });
              }}
            >
              <option value="wartosc">{cel.rodzaj === "power" ? "wartość (ERG)" : "wartość"}</option>
              <option value="zakres">zakres</option>
              <option value="rampa">rampa</option>
            </select>
          )}
          {cel && (
            <>
              <input className="pole w-14 py-1.5" inputMode="numeric" value={cel.od} aria-label="od" onChange={(e) => (tryb === "wartosc" ? ust(liczba(e.target.value), liczba(e.target.value)) : ust(liczba(e.target.value), cel.do))} />
              {tryb !== "wartosc" && (
                <>
                  <span>{tryb === "rampa" ? "→" : "–"}</span>
                  <input className="pole w-14 py-1.5" inputMode="numeric" value={cel.do} aria-label="do" onChange={(e) => ust(cel.od, liczba(e.target.value))} />
                </>
              )}
              <span className="text-szary">{JEDNOSTKA[cel.rodzaj]}</span>
              {prog && (
                <label className="flex items-center gap-1">
                  <span className="text-szary">=</span>
                  <input
                    key={wartosci}
                    className="pole w-28 py-1.5 font-bold"
                    defaultValue={wartosci}
                    aria-label={`Cel w ${jednostkaCelu(cel.rodzaj, sport)}`}
                    onBlur={(e) => {
                      if (e.target.value.trim() === wartosci) return;
                      const p = procentyZWartosci(cel.rodzaj, e.target.value, prog, sport);
                      const bezZmian = !p || (p.od === cel.od && p.do === cel.do);
                      if (bezZmian) e.target.value = wartosci;
                      else if (krok.rampa && p.od !== p.do) ust(p.od, p.do);
                      else zmien({ ...krok, rampa: false, cel: { ...cel, od: Math.min(p.od, p.do), do: Math.max(p.od, p.do) } });
                    }}
                    onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                  />
                  <span className="text-szary">{jednostkaCelu(cel.rodzaj, sport)}</span>
                </label>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
