"use client";

import type { Blok, Cel, Element, Krok, RodzajCelu } from "@/lib/plan/kroki";

// Edytor struktury treningu: kroki i bloki powtórzeń z celem w % progu.

function czasNaTekst(s: number | null | undefined): string {
  if (!s) return "";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sek = s % 60;
  if (h) return `${h}:${String(m).padStart(2, "0")}:${String(sek).padStart(2, "0")}`;
  return sek ? `${m}:${String(sek).padStart(2, "0")}` : String(m);
}

/** „10” = 10 min, „4:30” = 4 min 30 s, „1:15:00” = 1 h 15 min. */
export function tekstNaCzas(t: string): number | null {
  const cz = t.trim().replace(",", ".").split(":").map(Number);
  if (!cz.length || cz.some((x) => !Number.isFinite(x) || x < 0)) return null;
  const s = cz.length === 1 ? cz[0] * 60 : cz.length === 2 ? cz[0] * 60 + cz[1] : cz[0] * 3600 + cz[1] * 60 + cz[2];
  return s > 0 ? Math.round(s) : null;
}

const RODZAJE: { kod: RodzajCelu | ""; nazwa: string }[] = [
  { kod: "power", nazwa: "% FTP" },
  { kod: "hr", nazwa: "% LTHR" },
  { kod: "pace", nazwa: "% tempa" },
  { kod: "", nazwa: "bez celu" },
];

function nowyKrok(): Krok {
  return { typ: "krok", czas: 600, cel: { rodzaj: "power", od: 55, do: 65 }, opis: "" };
}

function PoleKroku({ krok, zmien, usun }: { krok: Krok; zmien: (k: Krok) => void; usun: () => void }) {
  const naDystans = !krok.czas && !!krok.dystans;
  const cel = krok.cel;
  const ustawCel = (c: Partial<Cel> | null) =>
    zmien({ ...krok, cel: c === null ? null : { rodzaj: "power", od: 55, do: 65, ...(cel ?? {}), ...c } });
  return (
    <div className="grid grid-cols-[1fr_auto] gap-2 rounded-2xl border border-ramka bg-white p-2.5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto]">
      <input
        className="pole py-2"
        placeholder="Opis (np. rozgrzewka)"
        value={krok.opis ?? ""}
        maxLength={80}
        onChange={(e) => zmien({ ...krok, opis: e.target.value })}
        aria-label="Opis kroku"
      />
      <button type="button" onClick={usun} className="przycisk-jasny min-h-9 px-3 sm:order-last" aria-label="Usuń krok">
        ×
      </button>
      <div className="col-span-2 flex gap-1 sm:col-span-1">
        <select
          className="pole w-auto py-2"
          value={naDystans ? "d" : "c"}
          aria-label="Czas czy dystans"
          onChange={(e) =>
            zmien(e.target.value === "d" ? { ...krok, czas: null, dystans: krok.dystans ?? 400 } : { ...krok, dystans: null, czas: krok.czas ?? 300 })
          }
        >
          <option value="c">czas</option>
          <option value="d">m</option>
        </select>
        {naDystans ? (
          <input
            className="pole py-2"
            inputMode="numeric"
            value={krok.dystans ?? ""}
            aria-label="Dystans w metrach"
            onChange={(e) => zmien({ ...krok, dystans: Number(e.target.value.replace(/\D/g, "")) || null })}
          />
        ) : (
          <input
            key={krok.czas ?? 0}
            className="pole py-2"
            defaultValue={czasNaTekst(krok.czas)}
            placeholder="min lub mm:ss"
            aria-label="Czas (minuty lub mm:ss)"
            onBlur={(e) => {
              const s = tekstNaCzas(e.target.value);
              e.target.value = czasNaTekst(s ?? krok.czas);
              if (s) zmien({ ...krok, czas: s });
            }}
          />
        )}
      </div>
      <div className="col-span-2 flex gap-1 sm:col-span-1">
        <select
          className="pole w-auto py-2"
          value={cel?.rodzaj ?? ""}
          aria-label="Rodzaj celu"
          onChange={(e) => ustawCel(e.target.value ? { rodzaj: e.target.value as RodzajCelu } : null)}
        >
          {RODZAJE.map((r) => (
            <option key={r.kod} value={r.kod}>
              {r.nazwa}
            </option>
          ))}
        </select>
        {cel && (
          <>
            <input
              className="pole w-16 py-2"
              inputMode="numeric"
              value={cel.od}
              aria-label="Cel od (%)"
              onChange={(e) => ustawCel({ od: Number(e.target.value.replace(/\D/g, "")) || 0 })}
            />
            <input
              className="pole w-16 py-2"
              inputMode="numeric"
              value={cel.do}
              aria-label="Cel do (%)"
              onChange={(e) => ustawCel({ do: Number(e.target.value.replace(/\D/g, "")) || 0 })}
            />
          </>
        )}
      </div>
    </div>
  );
}

export function EdytorKrokow({ kroki, zmien }: { kroki: Element[]; zmien: (k: Element[]) => void }) {
  const ustaw = (i: number, e: Element | null) => zmien(e === null ? kroki.filter((_, j) => j !== i) : kroki.map((x, j) => (j === i ? e : x)));
  const przesun = (i: number, o: number) => {
    const j = i + o;
    if (j < 0 || j >= kroki.length) return;
    const n = [...kroki];
    [n[i], n[j]] = [n[j], n[i]];
    zmien(n);
  };

  return (
    <div className="flex flex-col gap-2">
      {kroki.map((e, i) => (
        <div key={i} className="flex gap-1.5">
          <div className="flex flex-col justify-center gap-1">
            <button type="button" className="text-xs text-szary" onClick={() => przesun(i, -1)} aria-label="W górę">
              ▲
            </button>
            <button type="button" className="text-xs text-szary" onClick={() => przesun(i, 1)} aria-label="W dół">
              ▼
            </button>
          </div>
          <div className="min-w-0 flex-1">
            {e.typ === "krok" ? (
              <PoleKroku krok={e} zmien={(k) => ustaw(i, k)} usun={() => ustaw(i, null)} />
            ) : (
              <BlokEdycja blok={e} zmien={(b) => ustaw(i, b)} usun={() => ustaw(i, null)} />
            )}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="przycisk-jasny min-h-9" onClick={() => zmien([...kroki, nowyKrok()])}>
          + krok
        </button>
        <button
          type="button"
          className="przycisk-jasny min-h-9"
          onClick={() =>
            zmien([
              ...kroki,
              {
                typ: "blok",
                powtorzenia: 4,
                kroki: [
                  { typ: "krok", czas: 300, cel: { rodzaj: "power", od: 95, do: 105 }, opis: "" },
                  { typ: "krok", czas: 180, cel: { rodzaj: "power", od: 50, do: 60 }, opis: "" },
                ],
              },
            ])
          }
        >
          + blok powtórzeń
        </button>
      </div>
    </div>
  );
}

function BlokEdycja({ blok, zmien, usun }: { blok: Blok; zmien: (b: Blok) => void; usun: () => void }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border-2 border-dashed border-akcent/50 bg-blekit/40 p-2.5">
      <div className="flex items-center gap-2">
        <input
          className="pole w-16 py-2"
          inputMode="numeric"
          value={blok.powtorzenia}
          aria-label="Liczba powtórzeń"
          onChange={(e) => zmien({ ...blok, powtorzenia: Math.min(50, Number(e.target.value.replace(/\D/g, "")) || 1) })}
        />
        <span className="text-sm font-bold">× powtórz</span>
        <button type="button" onClick={usun} className="ml-auto text-xs font-semibold text-ostrzezenie">
          usuń blok
        </button>
      </div>
      {blok.kroki.map((k, i) => (
        <PoleKroku
          key={i}
          krok={k}
          zmien={(n) => zmien({ ...blok, kroki: blok.kroki.map((x, j) => (j === i ? n : x)) })}
          usun={() => zmien({ ...blok, kroki: blok.kroki.filter((_, j) => j !== i) })}
        />
      ))}
      <button type="button" className="self-start text-xs font-bold text-glowny" onClick={() => zmien({ ...blok, kroki: [...blok.kroki, nowyKrok()] })}>
        + krok w bloku
      </button>
    </div>
  );
}
