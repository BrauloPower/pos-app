"use client";

import { useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { bladZmian, BEZ_LIMITU, SPORTY_PROGOW, STREFY_TEMPA, type TypSportu, type UstawieniaSportu, type ZmianyProgow } from "@/lib/plan/strefy";
import type { WynikProgow } from "./progi-actions";

type Zapisz = (typ: TypSportu, z: ZmianyProgow) => Promise<WynikProgow>;
const mmss = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
const zMmss = (t: string) => {
  const m = t.trim().match(/^(\d{1,2})[:.,](\d{2})$/);
  return m && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
const NAZWA = Object.fromEntries(SPORTY_PROGOW.map((s) => [s.typ, s.nazwa])) as Record<TypSportu, string>;

export function ProgiIStrefy({ poczatek, ostrzezenie, zapisz }: { poczatek: UstawieniaSportu[]; ostrzezenie?: string; zapisz: Zapisz }) {
  const [sporty, setSporty] = useState(poczatek);
  const [typ, setTyp] = useState<TypSportu>(poczatek[0]?.typ ?? "Ride");
  const [stan, setStan] = useState<{ ok?: string; blad?: string }>({});
  const [wersja, setWersja] = useState(0);
  const u = sporty.find((s) => s.typ === typ);

  return (
    <>
      {ostrzezenie && <Komunikat rodzaj="blad">{ostrzezenie}</Komunikat>}
      <div className="flex w-fit flex-wrap gap-0.5 rounded-md bg-tlo p-0.5 text-sm font-bold" role="group" aria-label="Sport">
        {sporty.map((s) => (
          <button
            key={s.typ}
            type="button"
            aria-pressed={s.typ === typ}
            className={`rounded px-3 py-1.5 ${s.typ === typ ? "bg-atrament text-white" : ""}`}
            onClick={() => {
              setTyp(s.typ);
              setStan({});
            }}
          >
            {NAZWA[s.typ]}
          </button>
        ))}
      </div>
      {u && (
        <Formularz
          key={`${typ}-${wersja}`}
          u={u}
          zablokowany={!!ostrzezenie}
          stan={stan}
          zapisz={async (z) => {
            const w = await zapisz(typ, z);
            setStan({ ok: w.ok, blad: w.blad });
            if (w.sporty) {
              setSporty(w.sporty);
              setWersja((v) => v + 1);
            }
          }}
        />
      )}
    </>
  );
}

function Formularz({
  u,
  zablokowany,
  stan,
  zapisz,
}: {
  u: UstawieniaSportu;
  zablokowany: boolean;
  stan: { ok?: string; blad?: string };
  zapisz: (z: ZmianyProgow) => Promise<void>;
}) {
  const plywanie = u.typ === "Swim";
  const maMoc = u.typ === "Ride" || (u.typ === "Run" && u.moc.length > 0);
  const maTempo = u.typ === "Run" || plywanie;
  const tekst = (x: number | null) => (x === null ? "" : String(x));
  const [ftp, setFtp] = useState(tekst(u.ftp));
  const [lthr, setLthr] = useState(tekst(u.lthr));
  const [maxHr, setMaxHr] = useState(tekst(u.maxHr));
  const [tempo, setTempo] = useState(u.tempo ? mmss(u.tempo) : "");
  const bazaTempa = u.strefyTempa.length ? u.strefyTempa : STREFY_TEMPA;
  const [moc, setMoc] = useState<string[] | null>(null);
  const [tetno, setTetno] = useState<string[] | null>(null);
  const [strefyTempa, setStrefyTempa] = useState<string[] | null>(null);
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();

  const zmiany = (): ZmianyProgow => {
    const z: ZmianyProgow = {};
    const n = (t: string[]) => t.map((x) => Number(x.replace(",", ".")));
    if (maMoc && ftp !== tekst(u.ftp)) z.ftp = Number(ftp);
    if (lthr !== tekst(u.lthr)) z.lthr = Number(lthr);
    if (maxHr !== tekst(u.maxHr)) z.maxHr = Number(maxHr);
    if (maTempo && tempo !== (u.tempo ? mmss(u.tempo) : "")) z.tempo = zMmss(tempo);
    if (moc) z.moc = n(moc);
    if (strefyTempa) z.strefyTempa = n(strefyTempa);
    // górna granica ostatniej strefy tętna = tętno maksymalne
    if (tetno) z.tetno = n([...tetno.slice(0, -1), maxHr || tetno[tetno.length - 1]]);
    return z;
  };
  const z = zmiany();
  const zmienione = Object.keys(z).length > 0;
  const prog = { ftp: Number(ftp) || null, tempo: zMmss(tempo) || null };
  const watow = (p: number) => (prog.ftp ? `${Math.round((p / 100) * prog.ftp)} W` : `${p}%`);
  const naTempo = (p: number) => (prog.tempo ? mmss((prog.tempo * 100) / p) : `${p}%`);
  const pole = (v: string) => v.replace(/\D/g, "").slice(0, 3);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const b = bladZmian(z, u);
        setBlad(b ?? "");
        if (!b) start(() => zapisz(z));
      }}
    >
      <fieldset disabled={zablokowany || trwa} className="m-0 flex flex-col gap-4 border-0 p-0">
        <div className="flex flex-wrap items-end gap-3">
          {maMoc && <Pole etykieta="FTP (W)" wartosc={ftp} zmien={(v) => setFtp(pole(v))} przyklad="np. 250" />}
          {maTempo && (
            <Pole
              etykieta={plywanie ? "Tempo progowe (min/100 m)" : "Tempo progowe (min/km)"}
              wartosc={tempo}
              zmien={(v) => setTempo(v.replace(/[^\d:.,]/g, "").slice(0, 5))}
              przyklad={plywanie ? "np. 1:40" : "np. 4:15"}
            />
          )}
          <Pole etykieta="Tętno progowe" wartosc={lthr} zmien={(v) => setLthr(pole(v))} przyklad="np. 168" />
          <Pole etykieta="Tętno maksymalne" wartosc={maxHr} zmien={(v) => setMaxHr(pole(v))} przyklad="np. 188" />
        </div>
        {plywanie && u.tempo === 120 && <p className="m-0 text-[13px] text-ostrzezenie">2:00/100 m to wartość domyślna w intervals.icu. Sprawdź, czy pasuje do zawodnika.</p>}

        <div className="grid gap-4 lg:grid-cols-2">
          {maMoc && u.moc.length > 0 && (
            <Strefy tytul="Strefy mocy" jednostka="% FTP" nazwy={u.nazwyMocy} granice={u.moc} edycja={moc} ustaw={setMoc} opis={(od, doo) => zakres(od && watow(od), doo && watow(doo))} />
          )}
          {maTempo && (
            <Strefy
              tytul="Strefy tempa"
              jednostka="% tempa progowego"
              nazwy={u.nazwyTempa}
              granice={bazaTempa}
              edycja={strefyTempa}
              ustaw={setStrefyTempa}
              opis={(od, doo) => (od && doo ? `${naTempo(od)}–${naTempo(doo)}` : od ? `szybciej niż ${naTempo(od)}` : `wolniej niż ${naTempo(doo!)}`)}
            />
          )}
          {u.tetno.length > 0 && (
            <Strefy
              tytul="Strefy tętna"
              jednostka="ud./min"
              nazwy={u.nazwyTetna}
              granice={u.tetno}
              edycja={tetno}
              ustaw={setTetno}
              ostatniaStala
              opis={(od, doo) => zakres(od ? String(od + 1) : null, doo ? String(doo) : null)}
              uwaga={!tetno && (z.lthr !== undefined || z.maxHr !== undefined) ? "Po zapisie intervals.icu przeliczy te strefy z nowego tętna." : undefined}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className="przycisk" disabled={!zmienione}>
            {trwa ? "Zapisuję…" : `Zapisz: ${NAZWA[u.typ]}`}
          </button>
          {!zmienione && stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
          {(blad || stan.blad) && <Komunikat rodzaj="blad">{blad || stan.blad}</Komunikat>}
        </div>
      </fieldset>
    </form>
  );
}

const zakres = (od: string | null | 0, doo: string | null | 0) => (od && doo ? `${od}–${doo}` : od ? `od ${od}` : `do ${doo}`);

function Pole({ etykieta, wartosc, zmien, przyklad }: { etykieta: string; wartosc: string; zmien: (v: string) => void; przyklad: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="etykieta">{etykieta}</span>
      <input className="pole w-40" value={wartosc} placeholder={przyklad} onChange={(e) => zmien(e.target.value)} />
    </label>
  );
}

function Strefy({
  tytul,
  jednostka,
  nazwy,
  granice,
  edycja,
  ustaw,
  opis,
  uwaga,
  ostatniaStala = false,
}: {
  tytul: string;
  jednostka: string;
  nazwy: string[];
  granice: number[];
  edycja: string[] | null;
  ustaw: (t: string[] | null) => void;
  opis: (od: number | null, doo: number | null) => string;
  uwaga?: string;
  ostatniaStala?: boolean;
}) {
  const wart = edycja ? edycja.map((x) => Number(x.replace(",", ".")) || 0) : granice;
  return (
    <section className="flex flex-col gap-2 rounded-md border border-ramka p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-sm font-bold">{tytul}</h3>
        <button type="button" className="text-[12px] font-bold text-glowny" onClick={() => ustaw(edycja ? null : granice.map(String))}>
          {edycja ? "cofnij zmiany" : "zmień granice"}
        </button>
      </div>
      <ol className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
        {granice.map((g, i) => {
          const stala = g === BEZ_LIMITU || (ostatniaStala && i === granice.length - 1);
          return (
            <li key={i} className="flex min-h-8 items-center justify-between gap-2">
              <span className="min-w-0 truncate">
                <b className="font-mono">{i + 1}</b> {nazwy[i]}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {edycja && !stala && (
                  <label className="flex items-center gap-1 text-[12px] text-szary">
                    do
                    <input
                      className="pole w-18 py-1"
                      inputMode="decimal"
                      value={edycja[i]}
                      aria-label={`${tytul}: górna granica strefy ${i + 1} (${jednostka})`}
                      onChange={(e) => ustaw(edycja.map((x, j) => (j === i ? e.target.value.replace(/[^\d.,]/g, "").slice(0, 5) : x)))}
                    />
                  </label>
                )}
                <span className="font-mono text-szary">{opis(i ? wart[i - 1] : null, g === BEZ_LIMITU ? null : wart[i])}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {edycja && <span className="text-[11px] text-szary">Górna granica każdej strefy w {jednostka}.</span>}
      {uwaga && <span className="text-[12px] text-ostrzezenie">{uwaga}</span>}
    </section>
  );
}
