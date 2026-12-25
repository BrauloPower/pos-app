"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { kopiujProgram, usunProgram, zakonczProgram, zapiszProgram } from "@/app/silownia/actions";
import { Komunikat } from "@/components/Komunikat";
import { ListaCwiczen } from "@/components/plan/ListaCwiczen";
import { dataPL } from "@/lib/daty";
import {
  aktualneMaksima, czytajLiczbe, doFormularza, etykiety, JEDNOSTKI, kilogramy, koniecCyklu, kolejnaLitera, kopiaSesji, kopiujTydzien, ktoryTydzien, liczba, listaSesji,
  MAKS_SESJI, MAKS_TYGODNI, normalizujGrupy, nowaPozycja, nowaSesja, nowyKlucz, porzadkujTempo, pustyCel, zFormularza,
  type BladPola, type CelForm, type Maksimum, type PozycjaForm, type Program, type ProgramForm, type Rozgrzewka, type SesjaForm,
} from "@/lib/silownia/programy";
import { skrotSerii, type SeriaWyniku, type WynikiProgramu } from "@/lib/silownia/wyniki";
import { WynikiTreningow } from "./WynikiTreningow";
import { OknoMaksimum, type Osoba } from "./Maksima";
import { Okno } from "./Okno";
import { Przypisz, type Grupa, type Trwajacy } from "./Przypisz";
import { WyborCwiczenia, type CwiczenieNaLiscie } from "./WyborCwiczenia";

type Wynik = { ok?: string; blad?: string };
const MALE = "pole px-1.5 py-1 text-center";

/** Cykl na jednym ekranie: zakładki sesji, wiersze z ćwiczeniami i kolumny tygodni – jak w arkuszu. */
export function EdytorProgramu({
  baza,
  program,
  zawodnik,
  zawodnicy,
  grupy,
  trwajace,
  cwiczenia: poczatkowe,
  rozgrzewki,
  maksima,
  wyniki,
  dzis,
}: {
  baza: string;
  program: Program;
  zawodnik: Osoba | null;
  zawodnicy: Osoba[];
  grupy: Grupa[];
  trwajace: Trwajacy[];
  cwiczenia: CwiczenieNaLiscie[];
  rozgrzewki: Rozgrzewka[];
  maksima: Maksimum[];
  /** tylko w programie zawodnika */
  wyniki: WynikiProgramu | null;
  dzis: string;
}) {
  const router = useRouter();
  const [f, setF] = useState<ProgramForm>(() => doFormularza(program));
  const [wersja, setWersja] = useState(program.updated_at);
  const [zmieniony, setZmieniony] = useState(false);
  const [nr, setNr] = useState(0);
  const [cwiczenia, setCwiczenia] = useState(poczatkowe);
  const [bledy, setBledy] = useState<BladPola[]>([]);
  const [stan, setStan] = useState<Wynik>({});
  const [okno, setOkno] = useState<"podglad" | "przypisz" | "kopia" | null>(null);
  const [kopiaTygodnia, setKopiaTygodnia] = useState<number | null>(null);
  const [maksDla, setMaksDla] = useState<string | null>(null);
  const [rpe, setRpe] = useState(() => program.sesje.some((s) => s.pozycje.some((w) => w.cele.some((c) => c.target_rpe !== null))));
  const [serie, setSerie] = useState(() => program.sesje.some((s) => s.pozycje.some((w) => w.cele.some((c) => c.sets !== null || c.reps_min !== null))));
  const [ciagniety, setCiagniety] = useState<number | null>(null);
  const [nad, setNad] = useState<number | null>(null);
  const [trwa, start] = useTransition();
  const tabela = useRef<HTMLTableElement>(null);

  // Po zapisie strona przysyła świeże dane (nowe identyfikatory wierszy)
  if (program.updated_at !== wersja) {
    setWersja(program.updated_at);
    setF(doFormularza(program));
    setZmieniony(false);
    setBledy([]);
  }
  useEffect(() => {
    if (!zmieniony) return;
    const pytaj = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", pytaj);
    return () => window.removeEventListener("beforeunload", pytaj);
  }, [zmieniony]);

  const zmien = (z: Partial<ProgramForm>) => {
    setF((x) => ({ ...x, ...z }));
    setZmieniony(true);
  };
  const s: SesjaForm | undefined = f.sesje[Math.min(nr, f.sesje.length - 1)];
  const zmienSesje = (z: (x: SesjaForm) => SesjaForm) => {
    setF((x) => ({ ...x, sesje: x.sesje.map((y) => (y.klucz === s?.klucz ? z(y) : y)) }));
    setZmieniony(true);
  };
  const zmienPozycje = (z: (x: PozycjaForm[]) => PozycjaForm[]) => zmienSesje((x) => ({ ...x, pozycje: normalizujGrupy(z(x.pozycje)) }));
  const wiersz = (i: number, z: Partial<PozycjaForm>) => zmienSesje((x) => ({ ...x, pozycje: x.pozycje.map((w, j) => (j === i ? { ...w, ...z } : w)) }));
  const cel = (i: number, t: number, z: Partial<CelForm>) => zmienSesje((x) => ({ ...x, pozycje: x.pozycje.map((w, j) => (j === i ? { ...w, cele: { ...w.cele, [t]: { ...(w.cele[t] ?? pustyCel()), ...z } } } : w)) }));
  const przenies = (z: number, na: number) =>
    zmienPozycje((l) => {
      if (z === na || na < 0 || na >= l.length) return l;
      const n = [...l];
      const [w] = n.splice(z, 1);
      // wstawione między ćwiczenia superserii dołącza do niej, zamiast ją rozbijać
      const obok = n[na - 1]?.grupa ?? null;
      n.splice(na, 0, obok !== null && obok === n[na]?.grupa ? { ...w, grupa: obok } : w);
      return n;
    });
  /** Superseria z następnym wierszem; całe sąsiednie grupy łączą się w jedną. */
  const polacz = (i: number) =>
    zmienPozycje((l) => {
      const nowa = Math.max(0, ...l.map((w) => w.grupa ?? 0)) + 1;
      const [a, b] = [l[i].grupa, l[i + 1]?.grupa ?? null];
      return l.map((w, j) => (j === i || j === i + 1 || (w.grupa !== null && (w.grupa === a || w.grupa === b)) ? { ...w, grupa: nowa } : w));
    });

  const maks = useMemo(() => aktualneMaksima(maksima), [maksima]);
  const nazwy = useMemo(() => new Map(cwiczenia.map((c) => [c.id, c])), [cwiczenia]);
  /** „wiersz:tydzień” → zrobione serie */
  const zrobione = useMemo(() => new Map((wyniki?.treningi ?? []).flatMap((t) => t.pozycje.map((p) => [`${p.wiersz}:${t.tydzien}`, p.serie] as [string, SeriaWyniku[]]))), [wyniki]);
  const zle = useMemo(() => new Map(bledy.map((b) => [`${b.wiersz ?? b.sesja ?? ""}:${b.pole}`, b.tekst])), [bledy]);
  const blad = (klucz: string | null, pole: string) => (zle.has(`${klucz ?? ""}:${pole}`) ? { "aria-invalid": true as const, title: zle.get(`${klucz ?? ""}:${pole}`) } : {});
  const zlyStyl = " aria-invalid:border-ostrzezenie aria-invalid:bg-ostrzezenie-tlo";

  const sprawdz = () => {
    const w = zFormularza(f);
    setBledy(w.bledy);
    if (!w.bledy.length) return w.sesje;
    const i = f.sesje.findIndex((x) => x.klucz === w.bledy[0].sesja);
    if (i >= 0) setNr(i);
    setStan({ blad: w.bledy[0].tekst + (w.bledy.length > 1 ? ` Do poprawy jest jeszcze: ${w.bledy.length - 1}.` : "") });
    return null;
  };
  const wykonaj = (akcja: () => Promise<Wynik>, potem?: (w: Wynik) => void) =>
    start(async () => {
      try {
        const w = await akcja();
        setStan(w);
        if (!w.blad) potem?.(w);
      } catch {
        setStan({ blad: "Brak połączenia. Zmiany nie są zapisane, spróbuj ponownie." });
      }
    });
  const zapisz = (potem?: () => void) => {
    if (!sprawdz()) return;
    wykonaj(async () => {
      const w = await zapiszProgram(f);
      if (w.bledy) setBledy(w.bledy);
      return w;
    }, potem);
  };

  const tygodnie = Array.from({ length: f.tygodni }, (_, i) => i + 1);
  const teraz = program.status === "aktywny" && program.start_date ? ktoryTydzien(program.start_date, program.cycle_weeks, dzis) : 0;
  const doOdczytu = program.status === "zakonczony";
  const etyk = etykiety(s?.pozycje.map((w) => w.grupa) ?? []);
  const wroc = `${baza}/silownia${program.athlete_id ? `?z=${program.athlete_id}` : ""}`;

  return (
    <section className="flex flex-col gap-3" aria-label="Edytor programu">
      <div className="karta flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={wroc} className="przycisk-jasny" onClick={(e) => zmieniony && !confirm("Masz niezapisane zmiany. Wyjść bez zapisywania?") && e.preventDefault()}>
            ← Programy
          </Link>
          <span className={`znaczek ${program.status === "aktywny" ? "bg-ok-tlo text-ok" : "bg-tlo text-szary"}`}>
            {!program.athlete_id ? "szablon" : program.status === "aktywny" ? (teraz === 0 ? `start ${dataPL(program.start_date!)}` : teraz > program.cycle_weeks ? "cykl minął" : `tydzień ${teraz} z ${program.cycle_weeks}`) : program.status === "szkic" ? "szkic" : "zakończony"}
          </span>
          {zawodnik && <span className="font-bold">{zawodnik.nazwa}</span>}
          {program.start_date && (
            <span className="text-sm text-szary">
              {dataPL(program.start_date)} – {dataPL(koniecCyklu(program.start_date, program.cycle_weeks))}
            </span>
          )}
          <span className="ml-auto flex flex-wrap gap-2">
            <button type="button" className="przycisk-jasny" onClick={() => setOkno("podglad")} disabled={!s}>
              Podgląd zawodnika
            </button>
            <button type="button" className="przycisk-jasny" onClick={() => setOkno("kopia")} disabled={zmieniony || trwa} title={zmieniony ? "Najpierw zapisz zmiany" : undefined}>
              Kopiuj
            </button>
            {!doOdczytu && (
              <button type="button" className="przycisk-akcent" disabled={trwa} onClick={() => (zmieniony ? zapisz(() => setOkno("przypisz")) : sprawdz() && setOkno("przypisz"))}>
                {program.status === "aktywny" ? "Terminy" : "Przypisz"}
              </button>
            )}
            {!doOdczytu && (
              <button type="button" className="przycisk" disabled={trwa || !zmieniony} onClick={() => zapisz()}>
                {trwa ? "Zapisuję…" : zmieniony ? "Zapisz" : "Zapisane"}
              </button>
            )}
          </span>
        </div>
        <fieldset disabled={trwa || doOdczytu} className="m-0 grid min-w-0 gap-2 border-0 p-0 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_7rem]">
          <label className="flex flex-col gap-1 text-[12px] text-szary">
            Nazwa programu
            <input className={`pole font-bold${zlyStyl}`} value={f.name} maxLength={120} onChange={(e) => zmien({ name: e.target.value })} {...blad(null, "name")} />
          </label>
          <label className="flex flex-col gap-1 text-[12px] text-szary">
            Cel (widzi go zawodnik)
            <input className="pole" value={f.goal} maxLength={500} placeholder="np. siła maksymalna nóg" onChange={(e) => zmien({ goal: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-[12px] text-szary">
            Tygodnie
            <input className="pole" type="number" min={1} max={MAKS_TYGODNI} value={f.tygodni} onChange={(e) => zmien({ tygodni: Math.max(1, Math.min(MAKS_TYGODNI, Math.round(Number(e.target.value)) || 1)) })} />
          </label>
          <details className="md:col-span-3">
            <summary className="cursor-pointer text-[13px] font-semibold text-szary">Uwagi do programu{f.notes ? "" : " (brak)"}</summary>
            <textarea className="pole mt-1.5 min-h-32 w-full text-[13px]" aria-label="Uwagi do programu" value={f.notes} maxLength={4000} placeholder="np. jak dobierać ciężar w pierwszym tygodniu" onChange={(e) => zmien({ notes: e.target.value })} />
          </details>
        </fieldset>
        {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
        {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
        {program.status === "aktywny" && zmieniony && <p className="m-0 text-[13px] text-szary">Ten program trwa. Zmiany trafią tylko do przyszłych sesji, a wykonane zostaną bez zmian.</p>}
      </div>

      <div className="karta flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Sesje">
          {f.sesje.map((x, i) => (
            <button key={x.klucz} type="button" role="tab" aria-selected={x === s} onClick={() => setNr(i)} className={`min-h-9 rounded-full px-4 text-sm font-bold ${x === s ? "bg-wybrany text-white" : "bg-tlo text-szary"} ${bledy.some((b) => b.sesja === x.klucz) ? "ring-1 ring-ostrzezenie" : ""}`}>
              {x.label || "?"}
              <span className="ml-1.5 text-[12px] font-normal opacity-70">{x.pozycje.length}</span>
            </button>
          ))}
          {!doOdczytu && f.sesje.length < MAKS_SESJI && (
            <button type="button" className="min-h-9 rounded-full px-3 text-sm font-bold text-glowny" disabled={trwa} onClick={() => (zmien({ sesje: [...f.sesje, nowaSesja(kolejnaLitera(f.sesje))] }), setNr(f.sesje.length))}>
              + sesja
            </button>
          )}
        </div>

        {!s ? (
          <p className="m-0 text-sm text-szary">Dodaj pierwszą sesję, np. A.</p>
        ) : (
          <fieldset disabled={trwa || doOdczytu} className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
            <div className="flex flex-wrap items-end gap-2 text-[12px] text-szary">
              <label className="flex w-32 flex-col gap-1">
                Nazwa sesji
                <input className={`pole py-1.5${zlyStyl}`} value={s.label} maxLength={40} onChange={(e) => zmienSesje((x) => ({ ...x, label: e.target.value }))} {...blad(s.klucz, "label")} />
              </label>
              <label className="flex w-56 flex-col gap-1">
                Rozgrzewka
                <select className="pole py-1.5" value={s.warmup_template_id} onChange={(e) => zmienSesje((x) => ({ ...x, warmup_template_id: e.target.value }))}>
                  <option value="">bez rozgrzewki</option>
                  {rozgrzewki.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex w-20 flex-col gap-1">
                Czas (min)
                <input className={`pole py-1.5${zlyStyl}`} inputMode="numeric" value={s.minuty} onChange={(e) => zmienSesje((x) => ({ ...x, minuty: e.target.value }))} {...blad(s.klucz, "minuty")} />
              </label>
              <label className="flex w-20 flex-col gap-1">
                TSS
                <input className={`pole py-1.5${zlyStyl}`} inputMode="numeric" value={s.tss} onChange={(e) => zmienSesje((x) => ({ ...x, tss: e.target.value }))} {...blad(s.klucz, "tss")} />
              </label>
              <span className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-1 font-semibold">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" className="size-4 accent-akcent" checked={rpe} onChange={(e) => setRpe(e.target.checked)} />
                  RPE w tygodniach
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" className="size-4 accent-akcent" checked={serie} onChange={(e) => setSerie(e.target.checked)} />
                  Inne serie w tygodniach
                </label>
              </span>
              <span className="ml-auto flex min-h-9 items-center gap-4 font-bold">
                {f.sesje.length < MAKS_SESJI && (
                  <button
                    type="button"
                    className="text-glowny"
                    onClick={() => {
                      const i = f.sesje.indexOf(s);
                      zmien({ sesje: [...f.sesje.slice(0, i + 1), kopiaSesji(s, kolejnaLitera(f.sesje)), ...f.sesje.slice(i + 1)] });
                      setNr(i + 1);
                    }}
                  >
                    Kopiuj sesję
                  </button>
                )}
                <button
                  type="button"
                  className="text-ostrzezenie"
                  onClick={() => {
                    if (s.pozycje.length && !confirm(`Usunąć sesję ${s.label} razem z ćwiczeniami?`)) return;
                    zmien({ sesje: f.sesje.filter((x) => x !== s) });
                    setNr(Math.max(0, nr - 1));
                  }}
                >
                  Usuń sesję
                </button>
              </span>
            </div>

            {s.pozycje.length > 0 && (
              <div className="relative overflow-x-auto">
                <table
                  ref={tabela}
                  className="w-full border-collapse text-[13px]"
                  onKeyDown={(e) => {
                    // Enter: ta sama kolumna w następnym wierszu, jak w arkuszu
                    const pole = e.target as HTMLElement;
                    const kol = pole.dataset?.kol;
                    if (e.key !== "Enter" || !kol) return;
                    e.preventDefault();
                    const wszystkie = [...(tabela.current?.querySelectorAll<HTMLInputElement>(`[data-kol="${kol}"]`) ?? [])];
                    const dalej = wszystkie[wszystkie.indexOf(pole as HTMLInputElement) + (e.shiftKey ? -1 : 1)];
                    dalej?.focus();
                    dalej?.select?.();
                  }}
                >
                  <thead>
                    <tr className="text-left text-[12px] text-szary">
                      <th className="w-10 px-1 py-1 font-medium">#</th>
                      <th className="min-w-52 px-1 py-1 font-medium">Ćwiczenie</th>
                      <th className="w-12 px-1 py-1 text-center font-medium">Serie</th>
                      <th className="px-1 py-1 text-center font-medium">Powtórzenia</th>
                      <th className="w-16 px-1 py-1 text-center font-medium">Tempo</th>
                      <th className="w-20 px-1 py-1 text-center font-medium">Przerwa (s)</th>
                      <th className="w-14 px-1 py-1 text-center font-medium">Ciężar</th>
                      {tygodnie.map((t) => (
                        <th key={t} className={`min-w-18 px-1 py-1 text-center font-medium ${t === teraz ? "text-glowny" : ""}`}>
                          <span className="whitespace-nowrap">
                            Tydz. {t}
                            {!doOdczytu && f.tygodni > t && (
                              <button type="button" className="ml-1 font-bold text-glowny" aria-label={`Kopiuj tydzień ${t}`} title={`Kopiuj tydzień ${t} do następnych`} onClick={() => setKopiaTygodnia(t)}>
                                ⧉
                              </button>
                            )}
                          </span>
                        </th>
                      ))}
                      <th className="min-w-36 px-1 py-1 font-medium">Uwaga</th>
                      <th className="px-1 py-1">
                        <span className="sr-only">Akcje</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.pozycje.map((w, i) => {
                      const c = nazwy.get(w.exercise_id);
                      const m = maks.get(w.exercise_id);
                      const nazwa = c?.name ?? "Ćwiczenie";
                      const wGrupie = w.grupa !== null;
                      return (
                        <tr
                          key={w.klucz}
                          className={`border-t border-linia align-top ${nad === i && ciagniety !== null && ciagniety !== i ? "bg-blekit" : ""} ${ciagniety === i ? "opacity-40" : ""}`}
                          onDragOver={(e) => {
                            if (ciagniety === null) return;
                            e.preventDefault();
                            setNad(i);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (ciagniety !== null) przenies(ciagniety, i);
                            setCiagniety(null);
                            setNad(null);
                          }}
                        >
                          <td className={`px-1 py-1.5 ${wGrupie ? "border-l-3 border-l-akcent" : "border-l-3 border-l-transparent"}`}>
                            <button
                              type="button"
                              draggable={!doOdczytu}
                              className="flex min-h-7 cursor-grab items-center gap-1 font-mono font-bold"
                              title="Przeciągnij, żeby zmienić kolejność. Z klawiatury: strzałki w górę i w dół."
                              aria-label={`${etyk[i]} ${nazwa} – zmień kolejność strzałkami`}
                              onDragStart={(e) => {
                                e.dataTransfer.effectAllowed = "move";
                                e.dataTransfer.setData("text/plain", nazwa);
                                setCiagniety(i);
                              }}
                              onDragEnd={() => (setCiagniety(null), setNad(null))}
                              onKeyDown={(e) => {
                                if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                                e.preventDefault();
                                przenies(i, i + (e.key === "ArrowUp" ? -1 : 1));
                              }}
                            >
                              <span className="text-szary-jasny" aria-hidden>
                                ⠿
                              </span>
                              {etyk[i]}
                            </button>
                          </td>
                          <td className="px-1 py-1.5">
                            <span className="flex flex-col pt-1 leading-tight">
                              <b>{nazwa}</b>
                              {c?.name_pl && <span className="text-[12px] text-szary">({c.name_pl})</span>}
                              {wyniki?.ostatnio[w.exercise_id] && (
                                <span className="text-[12px] text-szary">
                                  ostatnio {dataPL(wyniki.ostatnio[w.exercise_id].dzien)}: <span className="font-mono text-atrament">{skrotSerii(wyniki.ostatnio[w.exercise_id].serie)}</span>
                                </span>
                              )}
                              {w.load_unit === "procent" && zawodnik && (
                                <button type="button" className={`self-start text-[12px] font-semibold ${m ? "text-glowny" : "text-ostrzezenie"}`} onClick={() => setMaksDla(w.exercise_id)}>
                                  {m ? `maks. ${liczba(m.max_kg)} kg` : "wpisz maksimum"}
                                </button>
                              )}
                            </span>
                          </td>
                          <td className="px-1 py-1.5">
                            <input data-kol="serie" className={MALE + zlyStyl} inputMode="numeric" value={w.serie} maxLength={2} aria-label={`Serie: ${nazwa}`} onChange={(e) => wiersz(i, { serie: e.target.value })} {...blad(w.klucz, "serie")} />
                          </td>
                          <td className="px-1 py-1.5">
                            <span className="flex items-center gap-1">
                              <input data-kol="powt" className={`${MALE} w-16 min-w-16${zlyStyl}`} value={w.powt} maxLength={11} placeholder="8-10" aria-label={`Powtórzenia: ${nazwa}`} onChange={(e) => wiersz(i, { powt: e.target.value })} {...blad(w.klucz, "powt")} />
                              <select className="pole w-auto px-1 py-1 text-[12px]" value={w.unit} aria-label={`Jednostka: ${nazwa}`} onChange={(e) => wiersz(i, { unit: e.target.value as PozycjaForm["unit"] })}>
                                {JEDNOSTKI.map((j) => (
                                  <option key={j.kod} value={j.kod}>
                                    {j.skrot}
                                  </option>
                                ))}
                              </select>
                              <label className="flex items-center gap-1 text-[12px] whitespace-nowrap text-szary">
                                <input type="checkbox" className="size-4 accent-akcent" checked={w.per_side} aria-label={`Na stronę: ${nazwa}`} onChange={(e) => wiersz(i, { per_side: e.target.checked })} />
                                /str.
                              </label>
                            </span>
                          </td>
                          <td className="px-1 py-1.5">
                            <input data-kol="tempo" className={MALE + zlyStyl} value={w.tempo} maxLength={7} placeholder="3010" aria-label={`Tempo: ${nazwa}`} onChange={(e) => wiersz(i, { tempo: porzadkujTempo(e.target.value).slice(0, 4) })} {...blad(w.klucz, "tempo")} />
                          </td>
                          <td className="px-1 py-1.5">
                            <input data-kol="przerwa" className={MALE + zlyStyl} value={w.przerwa} maxLength={11} placeholder="90-120" aria-label={`Przerwa: ${nazwa}`} onChange={(e) => wiersz(i, { przerwa: e.target.value })} {...blad(w.klucz, "przerwa")} />
                          </td>
                          <td className="px-1 py-1.5 text-center">
                            <button
                              type="button"
                              className="min-h-7 w-11 rounded-full border border-ramka text-[12px] font-bold"
                              aria-label={`Ciężar w ${w.load_unit === "kg" ? "kilogramach" : "procentach maksimum"}, zmień: ${nazwa}`}
                              title="Przełącz: kilogramy albo % maksimum"
                              onClick={() => {
                                if (Object.values(w.cele).some((x) => x.ciezar.trim()) && !confirm("Zmiana jednostki wyczyści wpisane ciężary w tym wierszu. Zmienić?")) return;
                                wiersz(i, { load_unit: w.load_unit === "kg" ? "procent" : "kg", cele: Object.fromEntries(Object.entries(w.cele).map(([t, x]) => [t, { ...x, ciezar: "" }])) });
                              }}
                            >
                              {w.load_unit === "kg" ? "kg" : "%"}
                            </button>
                          </td>
                          {tygodnie.map((t) => {
                            const x = w.cele[t] ?? pustyCel();
                            const zrob = w.id ? zrobione.get(`${w.id}:${t}`) : undefined;
                            const inne = zrob?.find((y) => y.cw !== w.exercise_id);
                            const pct = w.load_unit === "procent" && m ? czytajLiczbe(x.ciezar, 1, 150) : null;
                            return (
                              <td key={t} className={`px-1 py-1.5 ${t === teraz ? "bg-blekit/40" : ""} ${teraz && t < teraz ? "opacity-55" : ""}`}>
                                <span className="flex flex-col gap-1">
                                  <input data-kol={`t${t}`} className={MALE + zlyStyl} inputMode="decimal" value={x.ciezar} maxLength={7} placeholder={w.load_unit === "kg" ? "kg" : "%"} aria-label={`Tydzień ${t}, ciężar: ${nazwa}`} onChange={(e) => cel(i, t, { ciezar: e.target.value })} {...blad(w.klucz, `t${t}`)} />
                                  {pct ? <span className="text-center font-mono text-[11px] text-glowny">{liczba(kilogramy(pct, m!.max_kg))} kg</span> : null}
                                  {rpe && <input data-kol={`r${t}`} className={`${MALE} text-[12px]${zlyStyl}`} inputMode="decimal" value={x.rpe} maxLength={4} placeholder="RPE" aria-label={`Tydzień ${t}, RPE: ${nazwa}`} onChange={(e) => cel(i, t, { rpe: e.target.value })} {...blad(w.klucz, `r${t}`)} />}
                                  {serie && <input data-kol={`s${t}`} className={`${MALE} text-[12px]${zlyStyl}`} value={x.serie} maxLength={14} placeholder={`${w.serie || "3"}x${w.powt || "8"}`} aria-label={`Tydzień ${t}, inne serie: ${nazwa}`} onChange={(e) => cel(i, t, { serie: e.target.value })} {...blad(w.klucz, `s${t}`)} />}
                                  {zrob && (
                                    <span className="rounded bg-ok-tlo px-1 py-0.5 text-center font-mono text-[11px] leading-tight text-ok" title={`Zrobione: ${skrotSerii(zrob)}${inne ? `. Zamienione na: ${nazwy.get(inne.cw)?.name ?? "łatwiejszy wariant"}` : ""}`}>
                                      {skrotSerii(zrob, "")}
                                      {inne && "*"}
                                    </span>
                                  )}
                                </span>
                              </td>
                            );
                          })}
                          <td className="px-1 py-1.5">
                            <input data-kol="uwaga" className="pole px-2 py-1" value={w.uwaga} maxLength={500} placeholder="uwaga" aria-label={`Uwaga: ${nazwa}`} onChange={(e) => wiersz(i, { uwaga: e.target.value })} />
                          </td>
                          <td className="px-1 py-1.5">
                            <span className="flex items-center justify-end gap-2.5 pt-1 text-[12px] font-bold whitespace-nowrap">
                              {i < s.pozycje.length - 1 && !(wGrupie && s.pozycje[i + 1].grupa === w.grupa) && (
                                <button type="button" className="text-glowny" onClick={() => polacz(i)} title="Połącz w superserię z ćwiczeniem poniżej">
                                  superseria ↓
                                </button>
                              )}
                              {wGrupie && (
                                <button type="button" className="text-szary" onClick={() => zmienPozycje((l) => l.map((y, j) => (j === i ? { ...y, grupa: null } : y)))}>
                                  rozłącz
                                </button>
                              )}
                              <button type="button" className="text-glowny" aria-label={`Kopiuj wiersz: ${nazwa}`} title="Kopiuj wiersz" onClick={() => zmienPozycje((l) => [...l.slice(0, i + 1), { ...w, klucz: nowyKlucz(), id: null, cele: { ...w.cele } }, ...l.slice(i + 1)])}>
                                ⧉
                              </button>
                              <button type="button" className="min-w-5 text-[15px] text-ostrzezenie" aria-label={`Usuń: ${nazwa}`} title="Usuń wiersz" onClick={() => zmienPozycje((l) => l.filter((_, j) => j !== i))}>
                                ×
                              </button>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {!doOdczytu && (
              <WyborCwiczenia
                cwiczenia={cwiczenia}
                dodano={(c) => setCwiczenia((l) => [...l, c])}
                wybierz={(id) => zmienPozycje((l) => [...l, nowaPozycja(id, l.at(-1)?.load_unit)])}
              />
            )}
          </fieldset>
        )}
      </div>

      {wyniki && program.status !== "szkic" && <WynikiTreningow treningi={wyniki.treningi} sesje={new Map(program.sesje.map((x) => [x.id!, x.label]))} nazwy={nazwy} />}

      <div className="flex flex-wrap gap-4 px-2 text-sm font-bold">
        {program.status === "aktywny" && (
          <button type="button" className="text-ostrzezenie" disabled={trwa} onClick={() => confirm("Zakończyć program? Niewykonane sesje od dziś znikną z kalendarza zawodnika.") && wykonaj(() => zakonczProgram(program.id!))}>
            Zakończ program
          </button>
        )}
        {(program.status === "szkic" || !program.athlete_id) && (
          <button
            type="button"
            className="text-ostrzezenie"
            disabled={trwa}
            onClick={() =>
              confirm(`Usunąć „${program.name}”? Tego nie da się cofnąć.`) &&
              wykonaj(
                () => usunProgram(program.id!),
                () => router.push(wroc)
              )
            }
          >
            Usuń {program.athlete_id ? "szkic" : "szablon"}
          </button>
        )}
      </div>

      {okno === "podglad" && s && <Podglad f={f} poczatek={f.sesje.indexOf(s)} cwiczenia={nazwy} rozgrzewki={rozgrzewki} maksima={maks} zamknij={() => setOkno(null)} />}
      {okno === "kopia" && <Kopia program={program} zawodnicy={zawodnicy} zamknij={() => setOkno(null)} gotowe={(id) => router.push(`${baza}/silownia?p=${id}`)} />}
      {okno === "przypisz" && (
        <Przypisz
          program={program}
          zawodnicy={zawodnicy}
          grupy={grupy}
          trwajace={trwajace}
          dzis={dzis}
          zamknij={() => setOkno(null)}
          gotowe={(w) => {
            setStan(w);
            setOkno(null);
            router.refresh(); // przypisany program nie jest już szkicem
          }}
        />
      )}
      {kopiaTygodnia !== null && s && (
        <KopiaTygodnia
          z={kopiaTygodnia}
          tygodni={f.tygodni}
          zamknij={() => setKopiaTygodnia(null)}
          kopiuj={(doTyg, kg, pct, wszystkie) => {
            zmien({ sesje: f.sesje.map((x) => (wszystkie || x === s ? { ...x, pozycje: kopiujTydzien(x.pozycje, kopiaTygodnia, doTyg, kg, pct) } : x)) });
            setKopiaTygodnia(null);
          }}
        />
      )}
      {maksDla && zawodnik && nazwy.get(maksDla) && (
        <OknoMaksimum
          zawodnik={zawodnik}
          cwiczenie={nazwy.get(maksDla)!}
          biezace={maks.get(maksDla)}
          zamknij={() => setMaksDla(null)}
          gotowe={(w) => {
            setStan(w);
            setMaksDla(null);
          }}
        />
      )}
    </section>
  );
}

function KopiaTygodnia({ z, tygodni, zamknij, kopiuj }: { z: number; tygodni: number; zamknij: () => void; kopiuj: (doTyg: number[], kg: number, pct: number, wszystkie: boolean) => void }) {
  const [ile, setIle] = useState<"nastepny" | "wszystkie">("nastepny");
  const [kg, setKg] = useState("0");
  const [pct, setPct] = useState("0");
  const [sesje, setSesje] = useState(false);
  const doTyg = ile === "nastepny" ? [z + 1] : Array.from({ length: tygodni - z }, (_, i) => z + 1 + i);
  const [a, b] = [czytajLiczbe(kg, 0, 100), czytajLiczbe(pct, 0, 50)];
  return (
    <Okno tytul={`Kopiuj tydzień ${z}`} zamknij={zamknij} szerokosc="max-w-md">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (a !== undefined && b !== undefined) kopiuj(doTyg, a ?? 0, b ?? 0, sesje);
        }}
      >
        {z + 1 < tygodni && (
          <label className="flex flex-col gap-1 text-[13px] text-szary">
            Dokąd
            <select className="pole" value={ile} onChange={(e) => setIle(e.target.value as typeof ile)}>
              <option value="nastepny">do tygodnia {z + 1}</option>
              <option value="wszystkie">
                do tygodni {z + 1}-{tygodni}
              </option>
            </select>
          </label>
        )}
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-[13px] text-szary">
            Dodaj co tydzień (kg)
            <input className="pole" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} aria-invalid={a === undefined} />
          </label>
          <label className="flex flex-col gap-1 text-[13px] text-szary">
            Dodaj co tydzień (pkt %)
            <input className="pole" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} aria-invalid={b === undefined} />
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-akcent" checked={sesje} onChange={(e) => setSesje(e.target.checked)} />
          We wszystkich sesjach programu
        </label>
        <p className="m-0 text-[13px] text-szary">Skopiują się ciężary, RPE i inne serie. Wpisane wcześniej cele w tych tygodniach zostaną zastąpione.</p>
        <button type="submit" className="przycisk self-start" disabled={a === undefined || b === undefined}>
          Kopiuj
        </button>
      </form>
    </Okno>
  );
}

function Kopia({ program, zawodnicy, zamknij, gotowe }: { program: Program; zawodnicy: Osoba[]; zamknij: () => void; gotowe: (id: string) => void }) {
  const [dla, setDla] = useState(program.athlete_id ? "" : (zawodnicy[0]?.id ?? ""));
  const [nazwa, setNazwa] = useState(program.name);
  const [blad, setBlad] = useState("");
  const [trwa, start] = useTransition();
  return (
    <Okno tytul="Kopiuj program" zamknij={zamknij} szerokosc="max-w-md">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            try {
              const w = await kopiujProgram(program.id!, dla || null, nazwa);
              if (w.blad || !w.id) setBlad(w.blad ?? "Nie udało się skopiować.");
              else gotowe(w.id);
            } catch {
              setBlad("Brak połączenia. Spróbuj ponownie.");
            }
          });
        }}
      >
        <label className="flex flex-col gap-1 text-[13px] text-szary">
          Zapisz jako
          <select className="pole" value={dla} onChange={(e) => setDla(e.target.value)}>
            <option value="">szablon</option>
            {zawodnicy.map((z) => (
              <option key={z.id} value={z.id}>
                szkic dla: {z.nazwa}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[13px] text-szary">
          Nazwa
          <input className="pole" value={nazwa} maxLength={120} onChange={(e) => setNazwa(e.target.value)} />
        </label>
        {blad && <Komunikat rodzaj="blad">{blad}</Komunikat>}
        <button type="submit" className="przycisk self-start" disabled={trwa}>
          {trwa ? "Kopiuję…" : "Utwórz kopię"}
        </button>
      </form>
    </Okno>
  );
}

function Podglad({ f, poczatek, cwiczenia, rozgrzewki, maksima, zamknij }: { f: ProgramForm; poczatek: number; cwiczenia: Map<string, CwiczenieNaLiscie>; rozgrzewki: Rozgrzewka[]; maksima: Map<string, Maksimum>; zamknij: () => void }) {
  const [nr, setNr] = useState(poczatek);
  const [t, setT] = useState(1);
  const sesje = zFormularza(f).sesje;
  const s = sesje[nr];
  const lista = listaSesji(s, t, { cwiczenia, rozgrzewki: new Map(rozgrzewki.map((r) => [r.id, r])), maksima: new Map([...maksima].map(([id, m]) => [id, m.max_kg])) });
  return (
    <Okno tytul="Tak zobaczy to zawodnik" zamknij={zamknij} szerokosc="max-w-lg">
      <div className="flex gap-2">
        <select className="pole" value={nr} onChange={(e) => setNr(Number(e.target.value))} aria-label="Sesja">
          {sesje.map((x, i) => (
            <option key={i} value={i}>
              Sesja {x.label}
            </option>
          ))}
        </select>
        <select className="pole" value={t} onChange={(e) => setT(Number(e.target.value))} aria-label="Tydzień">
          {Array.from({ length: f.tygodni }, (_, i) => (
            <option key={i} value={i + 1}>
              Tydzień {i + 1}
            </option>
          ))}
        </select>
      </div>
      <div className="mx-auto w-full max-w-[390px] rounded-[28px] border-4 border-siatka bg-strona p-3">
        <div className="karta flex flex-col gap-2 p-3 sm:p-3">
          <span className="font-bold">{`${f.name} · ${s.label}`}</span>
          <span className="text-[13px] text-szary">
            {[s.minutes && `${s.minutes} min`, s.tss !== null && `TSS ~${s.tss}`, `tydzień ${t} z ${f.tygodni}`].filter(Boolean).join(" · ")}
            {f.goal && ` · ${f.goal}`}
          </span>
          {lista.length ? <ListaCwiczen lista={lista} /> : <span className="text-sm text-szary">Ta sesja nie ma jeszcze ćwiczeń.</span>}
        </div>
      </div>
      <p className="m-0 text-[13px] text-szary">W planie zawodnika kliknięcie nazwy ćwiczenia otwiera film i opis.</p>
    </Okno>
  );
}
