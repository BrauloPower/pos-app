"use client";

import { useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { bladZmian, BEZ_LIMITU, COGGAN_MOC, cogganTetno, nazwyTetna, SPORTY_PROGOW, STREFY_TEMPA, strefyTetna, strefyTetnaDomyslne, type TypSportu, type UstawieniaSportu, type ZmianyProgow } from "@/lib/plan/strefy";
import type { WynikProgow } from "./progi-actions";

type Zapisz = (typ: TypSportu, z: ZmianyProgow) => Promise<WynikProgow>;
const mmss = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
const zMmss = (t: string) => {
  const m = t.trim().match(/^(\d{1,2})[:.,](\d{2})$/);
  return m && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
/** null = bez zmian, "domyslne" = strefy domyślne, tablica = granice wpisane ręcznie */
type Edycja = null | "domyslne" | string[];
const rowne = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const naLiczby = (t: string[]) => t.map((x) => Number(x.replace(",", ".")));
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
  const [moc, setMoc] = useState<Edycja>(null);
  const [tetno, setTetno] = useState<Edycja>(null);
  const [strefyTempa, setStrefyTempa] = useState<Edycja>(null);
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();

  // Granice, które zostaną zapisane – dokładnie te, które widać na ekranie
  const progowe = Number(lthr) || null;
  const maks = Number(maxHr) || null;
  const granice = (e: Edycja, obecne: number[], domyslne: number[]) => (Array.isArray(e) ? naLiczby(e) : e === "domyslne" || !obecne.length ? domyslne : obecne);
  const graniceMocy = granice(moc, u.moc, COGGAN_MOC);
  const graniceTempa = granice(strefyTempa, u.strefyTempa, STREFY_TEMPA);
  const autoTetno = strefyTetna(u, progowe, maks);
  const graniceTetna = [...granice(tetno, autoTetno, cogganTetno(progowe, maks) ?? autoTetno)];
  // górna granica ostatniej strefy tętna = tętno maksymalne
  if (maks && graniceTetna.length) graniceTetna[graniceTetna.length - 1] = maks;

  const zmiany = (): ZmianyProgow => {
    const z: ZmianyProgow = {};
    if (maMoc && ftp !== tekst(u.ftp)) z.ftp = Number(ftp);
    if (lthr !== tekst(u.lthr)) z.lthr = Number(lthr);
    if (maxHr !== tekst(u.maxHr)) z.maxHr = Number(maxHr);
    if (maTempo && tempo !== (u.tempo ? mmss(u.tempo) : "")) z.tempo = zMmss(tempo);
    if (maMoc && !rowne(graniceMocy, u.moc)) z.moc = graniceMocy;
    if (maTempo && (u.strefyTempa.length || strefyTempa) && !rowne(graniceTempa, u.strefyTempa)) z.strefyTempa = graniceTempa;
    if (!rowne(graniceTetna, u.tetno)) z.tetno = graniceTetna;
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
          {maMoc && (
            <Strefy tytul="Strefy mocy" jednostka="% FTP" nazwy={u.nazwyMocy} granice={graniceMocy} edycja={moc} ustaw={setMoc} przywroc={rowne(graniceMocy, COGGAN_MOC) ? undefined : "przywróć Coggana"} opis={(od, doo) => zakres(od && watow(od), doo && watow(doo))} />
          )}
          {maTempo && (
            <Strefy
              tytul="Strefy tempa"
              jednostka="% tempa progowego"
              nazwy={u.nazwyTempa}
              granice={graniceTempa}
              przywroc={rowne(graniceTempa, STREFY_TEMPA) ? undefined : "przywróć domyślne"}
              edycja={strefyTempa}
              ustaw={setStrefyTempa}
              opis={(od, doo) => (od && doo ? `${naTempo(od)}–${naTempo(doo)}` : od ? `szybciej niż ${naTempo(od)}` : `wolniej niż ${naTempo(doo!)}`)}
            />
          )}
          {graniceTetna.length > 0 && (
            <Strefy
              tytul="Strefy tętna"
              jednostka="ud./min"
              nazwy={graniceTetna.length === u.nazwyTetna.length ? u.nazwyTetna : nazwyTetna(graniceTetna.length)}
              granice={graniceTetna}
              przywroc={cogganTetno(progowe, maks) && !rowne(graniceTetna, cogganTetno(progowe, maks)!) ? "przywróć Coggana" : undefined}
              edycja={tetno}
              ustaw={setTetno}
              ostatniaStala
              opis={(od, doo) => zakres(od ? String(od + 1) : null, doo ? String(doo) : null)}
              uwaga={z.tetno && !tetno ? (strefyTetnaDomyslne(u) ? "5 stref Coggana z tętna progowego. W intervals.icu są jeszcze inne – kliknij Zapisz." : "Granice przesunęły się razem z progiem.") : undefined}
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
  przywroc,
  ostatniaStala = false,
}: {
  tytul: string;
  jednostka: string;
  nazwy: string[];
  granice: number[];
  edycja: Edycja;
  ustaw: (t: Edycja) => void;
  przywroc?: string; // etykieta przycisku; brak = strefy są już domyślne
  opis: (od: number | null, doo: number | null) => string;
  uwaga?: string;
  ostatniaStala?: boolean;
}) {
  const pola = Array.isArray(edycja) ? edycja : null;
  const wart = granice.map((x) => x || 0);
  return (
    <section className="flex flex-col gap-2 rounded-md border border-ramka p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-sm font-bold">{tytul}</h3>
        <span className="flex flex-wrap justify-end gap-x-3">
          {przywroc && (
            <button type="button" className="text-[12px] font-bold text-glowny" onClick={() => ustaw("domyslne")}>
              {przywroc}
            </button>
          )}
          {edycja && (
            <button type="button" className="text-[12px] font-bold text-glowny" onClick={() => ustaw(null)}>
              cofnij zmiany
            </button>
          )}
          {!pola && (
            <button type="button" className="text-[12px] font-bold text-glowny" onClick={() => ustaw(granice.map(String))}>
              zmień granice
            </button>
          )}
        </span>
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
                {pola && !stala && (
                  <label className="flex items-center gap-1 text-[12px] text-szary">
                    do
                    <input
                      className="pole w-18 py-1"
                      inputMode="decimal"
                      value={pola[i]}
                      aria-label={`${tytul}: górna granica strefy ${i + 1} (${jednostka})`}
                      onChange={(e) => ustaw(pola.map((x, j) => (j === i ? e.target.value.replace(/[^\d.,]/g, "").slice(0, 5) : x)))}
                    />
                  </label>
                )}
                <span className="font-mono text-szary">{opis(i ? wart[i - 1] : null, g === BEZ_LIMITU ? null : wart[i])}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {pola && <span className="text-[11px] text-szary">Górna granica każdej strefy w {jednostka}.</span>}
      {uwaga && <span className="text-[12px] text-ostrzezenie">{uwaga}</span>}
    </section>
  );
}
