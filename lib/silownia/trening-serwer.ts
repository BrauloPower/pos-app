import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { STREFA } from "@/lib/daty";
import { POLA_CWICZENIA, poprawneId, type Cwiczenie } from "./cwiczenia";
import { aktualneMaksima, etykiety, kilogramy, MAKS_TYGODNI, type Cel, type Jednostka, type JednostkaCiezaru, type Maksimum } from "./programy";
import { kluczSesji, MAKS_SERII, wierszeTreningu, type DaneZapisu, type OdpowiedzZapisu, type PaczkaTreningu, type Wynik, type ZmianaSerii } from "./trening";

// `supabase` to klient zalogowanego zawodnika: o tym, co widzi i co może poprawić, decyduje RLS.

interface Wiersz {
  id: string;
  position: number;
  superset_group: number | null;
  exercise_id: string;
  sets: number;
  reps_min: number;
  reps_max: number;
  unit: Jednostka;
  per_side: boolean;
  tempo: string | null;
  rest_min_s: number | null;
  rest_max_s: number | null;
  note: string | null;
  load_unit: JednostkaCiezaru;
  retired_at: string | null;
  replaces_id: string | null;
  week_targets: Cel[];
}
interface Seria {
  session_exercise_id: string;
  exercise_id: string;
  set_no: number;
  reps: number | null;
  load_kg: number | null;
  seconds: number | null;
  meters: number | null;
}
const num = (x: unknown) => (x === null || x === undefined ? null : Number(x));
const wynik = (s: Seria): Wynik => ({ nr: s.set_no, cw: s.exercise_id, ciezar: num(s.load_kg), ile: num(s.reps ?? s.seconds ?? s.meters) });
const dzienWPolsce = (t: string) => new Intl.DateTimeFormat("en-CA", { timeZone: STREFA }).format(new Date(t));

export async function wczytajTrening(supabase: SupabaseClient, zawodnik: string, sesja: string, tydzien: number): Promise<PaczkaTreningu | null> {
  if (!poprawneId(sesja) || !Number.isInteger(tydzien) || tydzien < 1 || tydzien > MAKS_TYGODNI) return null;
  const wczytano = new Date().toISOString(); // przed odczytem, żeby nie uznać za wczytane wpisu, który dopiero dochodzi
  const [{ data: s }, { data: log }] = await Promise.all([
    supabase
      .from("program_sessions")
      .select(
        `id, label, archived_at, warmup_template_id, programs(name, goal, cycle_weeks, athlete_id),
         session_exercises(id, position, superset_group, exercise_id, sets, reps_min, reps_max, unit, per_side, tempo, rest_min_s, rest_max_s, note, load_unit, retired_at, replaces_id,
           week_targets(week_no, target_load, target_pct, target_rpe, sets, reps_min, reps_max))`
      )
      .eq("id", sesja)
      .maybeSingle(),
    supabase
      .from("workout_logs")
      .select("id, status, performed_at, set_logs(session_exercise_id, exercise_id, set_no, reps, load_kg, seconds, meters)")
      .eq("athlete_id", zawodnik)
      .eq("program_session_id", sesja)
      .eq("week_no", tydzien)
      .maybeSingle(),
  ]);
  const program = s?.programs as unknown as { name: string; goal: string | null; cycle_weeks: number; athlete_id: string | null } | null;
  if (!s || !program || program.athlete_id !== zawodnik || tydzien > program.cycle_weeks || (s.archived_at && !log)) return null;

  const serieWpisu = ((log?.set_logs ?? []) as Seria[]).sort((a, b) => a.set_no - b.set_no);
  const wiersze = wierszeTreningu((s.session_exercises ?? []) as unknown as Wiersz[], new Set(serieWpisu.map((x) => x.session_exercise_id)));
  const [{ data: cw }, { data: roz }, { data: maks }, { data: wczesniej }, { data: otwarty }] = await Promise.all([
    supabase.from("exercises").select(POLA_CWICZENIA),
    s.warmup_template_id ? supabase.from("warmup_items").select("position, exercise_id, quantity, tempo, note").eq("template_id", s.warmup_template_id).order("position") : { data: [] },
    wiersze.some((w) => w.load_unit === "procent")
      ? supabase.from("exercise_maxes").select("id, athlete_id, exercise_id, max_kg, from_load, from_reps, day").eq("athlete_id", zawodnik).order("day", { ascending: false }).limit(500)
      : { data: [] },
    supabase
      .from("workout_logs")
      .select("id, performed_at, set_logs(session_exercise_id, exercise_id, set_no, reps, load_kg, seconds, meters)")
      .eq("athlete_id", zawodnik)
      .neq("status", "pominiety")
      .order("performed_at", { ascending: false })
      .limit(40),
    log ? supabase.rpc("wpis_otwarty", { p_log: log.id }) : { data: true },
  ]);

  const biblioteka = (cw ?? []) as unknown as Cwiczenie[];
  const warianty = new Set(wiersze.flatMap((w) => [w.exercise_id, biblioteka.find((c) => c.id === w.exercise_id)?.easier_exercise_id].filter((x): x is string => !!x)));
  const rozgrzewka = ((roz ?? []) as { exercise_id: string; quantity: string | null; tempo: string | null; note: string | null }[]).map((r) => ({ cw: r.exercise_id, ilosc: r.quantity ?? "", tempo: r.tempo, uwaga: r.note }));
  const potrzebne = new Set([...warianty, ...rozgrzewka.map((r) => r.cw), ...serieWpisu.map((x) => x.exercise_id)]);

  // Poprzedni wynik: najnowszy wcześniejszy trening, w którym było to ćwiczenie
  const poprzednie: PaczkaTreningu["poprzednie"] = {};
  for (const l of (wczesniej ?? []) as { id: string; performed_at: string; set_logs: Seria[] }[]) {
    if (l.id === log?.id || (log && l.performed_at > (log.performed_at as string))) continue;
    for (const id of warianty) {
      if (poprzednie[id]) continue;
      const serie = l.set_logs.filter((x) => x.exercise_id === id).sort((a, b) => a.set_no - b.set_no);
      if (serie.length) poprzednie[id] = { dzien: dzienWPolsce(l.performed_at), serie: serie.map(wynik) };
    }
  }

  const maksima = aktualneMaksima((maks ?? []) as Maksimum[]);
  const nry = etykiety(wiersze.map((w) => w.grupa));
  const wpisane: Record<string, Wynik[]> = {};
  for (const x of serieWpisu) (wpisane[x.session_exercise_id] ??= []).push(wynik(x));
  return {
    zawodnik,
    sesja,
    tydzien,
    tygodni: program.cycle_weeks,
    program: program.name,
    nazwa: s.label as string,
    cel: program.goal,
    pozycje: wiersze.map((w, i) => {
      const cel = w.week_targets.find((c) => c.week_no === tydzien);
      const max = maksima.get(w.exercise_id)?.max_kg;
      const procent = w.load_unit === "procent" ? num(cel?.target_pct) : null;
      return {
        id: w.id,
        nr: nry[i],
        grupa: w.grupa,
        cw: w.exercise_id,
        serie: cel?.sets ?? w.sets,
        od: cel?.reps_min ?? w.reps_min,
        doo: cel?.reps_max ?? w.reps_max,
        unit: w.unit,
        na_strone: w.per_side,
        tempo: w.tempo,
        przerwa: [w.rest_min_s, w.rest_max_s],
        uwaga: w.note,
        rpe: num(cel?.target_rpe),
        ciezar: procent !== null ? (max ? kilogramy(procent, Number(max)) : null) : num(cel?.target_load),
        procent,
      };
    }),
    rozgrzewka,
    cwiczenia: biblioteka.filter((c) => potrzebne.has(c.id)),
    poprzednie,
    wczytano,
    wpis: log ? { zakonczony: log.status === "zakonczony", otwarty: otwarty === true, start: log.performed_at as string, serie: wpisane } : null,
  };
}

export type StatusSesji = "w_trakcie" | "zakonczony" | "pominiety";
/** Statusy sesji z programu, które zawodnik już zaczął; klucz z `kluczSesji`. */
export async function statusySesji(supabase: SupabaseClient, zawodnik: string, sesje: (string | null)[]): Promise<Map<string, StatusSesji>> {
  const id = [...new Set(sesje.filter((x): x is string => !!x))];
  if (!id.length) return new Map();
  const { data } = await supabase.from("workout_logs").select("program_session_id, week_no, status").eq("athlete_id", zawodnik).in("program_session_id", id);
  return new Map((data ?? []).map((l) => [kluczSesji(l.program_session_id as string, l.week_no as number), l.status as StatusSesji]));
}

/* ------------------------------ Zapis ------------------------------ */

function sprawdz(d: unknown): DaneZapisu | null {
  const x = (d && typeof d === "object" ? d : {}) as Record<string, unknown>;
  const start = typeof x.start === "string" ? Date.parse(x.start) : NaN;
  if (!poprawneId(x.zawodnik) || !poprawneId(x.sesja) || !Number.isInteger(x.tydzien) || Number.isNaN(start) || !Array.isArray(x.zmiany) || x.zmiany.length > 500) return null;
  const zakres = (v: unknown, maks: number) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= maks;
  const zmiany: ZmianaSerii[] = [];
  for (const z of x.zmiany as Record<string, unknown>[]) {
    if (!z || !poprawneId(z.pozycja) || !Number.isInteger(z.nr) || (z.nr as number) < 1 || (z.nr as number) > MAKS_SERII) return null;
    const w = z.wynik as Record<string, unknown> | null;
    if (w !== null && (!w || !poprawneId(w.cw) || !zakres(w.ile, 10000) || !(w.ciezar === null || zakres(w.ciezar, 1000)))) return null;
    zmiany.push({ pozycja: z.pozycja, nr: z.nr as number, wynik: w && { cw: w.cw as string, ciezar: w.ciezar as number | null, ile: w.ile as number } });
  }
  return {
    zawodnik: x.zawodnik,
    sesja: x.sesja,
    tydzien: x.tydzien as number,
    // zegar w telefonie może się spieszyć
    start: new Date(Math.min(start, Date.now())).toISOString(),
    zakonczony: typeof x.zakonczony === "boolean" ? x.zakonczony : undefined,
    zmiany,
  };
}

/** Dopisuje zmienione serie. Powtórzona wysyłka niczego nie dubluje, bo seria ma stały numer. */
export async function zapiszTrening(supabase: SupabaseClient, zawodnik: string, surowe: unknown): Promise<OdpowiedzZapisu & { kod?: number }> {
  const d = sprawdz(surowe);
  if (!d) return { blad: "Nieprawidłowe dane treningu.", kod: 400 };
  if (d.zawodnik !== zawodnik) return { blad: "Te wpisy należą do innego konta.", kod: 409 };

  const znajdz = () => supabase.from("workout_logs").select("id").eq("athlete_id", zawodnik).eq("program_session_id", d.sesja).eq("week_no", d.tydzien).maybeSingle();
  let { data: log, error } = await znajdz();
  if (error) return { blad: "Nie udało się zapisać treningu.", kod: 503 };
  if (!log) {
    if (!d.zmiany.some((z) => z.wynik) && !d.zakonczony) return { ok: true, czas: new Date().toISOString() };
    ({ data: log, error } = await supabase.from("workout_logs").insert({ athlete_id: zawodnik, program_session_id: d.sesja, week_no: d.tydzien, performed_at: d.start, status: "w_trakcie" }).select("id").single());
    if (error?.code === "23505") ({ data: log, error } = await znajdz()); // zdążył zapisać drugi telefon
    if (error || !log) return error?.code === "P0001" || error?.code === "42501" ? { blad: error.code === "P0001" ? error.message : "Ten program nie jest już dostępny.", kod: 422 } : { blad: "Nie udało się zapisać treningu.", kod: 503 };
  }
  const id = log.id as string;
  const odrzucone: NonNullable<OdpowiedzZapisu["odrzucone"]> = [];
  const doZapisu = d.zmiany.filter((z) => z.wynik);
  if (doZapisu.length) {
    const { data: jednostki, error: b } = await supabase.from("session_exercises").select("id, unit").in("id", [...new Set(doZapisu.map((z) => z.pozycja))]);
    if (b) return { blad: "Nie udało się zapisać treningu.", kod: 503 };
    const unit = new Map((jednostki ?? []).map((x) => [x.id as string, x.unit as Jednostka]));
    const wiersz = ({ pozycja, nr, wynik: w }: ZmianaSerii) => {
      const u = unit.get(pozycja) ?? "reps";
      return {
        workout_log_id: id, session_exercise_id: pozycja, set_no: nr, exercise_id: w!.cw, load_kg: w!.ciezar,
        reps: u === "reps" ? Math.round(w!.ile) : null, seconds: u === "seconds" ? Math.round(w!.ile) : null, meters: u === "meters" ? w!.ile : null,
      };
    };
    const zapisz = (z: ZmianaSerii[]) => supabase.from("set_logs").upsert(z.map(wiersz), { onConflict: "workout_log_id,session_exercise_id,set_no" });
    const w = await zapisz(doZapisu);
    if (w.error?.code === "42501") return { zamkniety: true, blad: "Minął czas na wpisy do tego treningu.", kod: 422 };
    if (w.error) {
      // jedna błędna seria nie może zatrzymać pozostałych
      for (const z of doZapisu) {
        const { error: e } = await zapisz([z]);
        if (!e) continue;
        if (e.code !== "P0001" && !e.code?.startsWith("23")) return { blad: "Nie udało się zapisać treningu.", kod: 503 };
        odrzucone.push({ pozycja: z.pozycja, nr: z.nr, powod: e.code === "P0001" ? e.message : "Nieprawidłowa wartość." });
      }
    }
  }
  const cofniete = new Map<string, number[]>();
  for (const z of d.zmiany) if (!z.wynik) cofniete.set(z.pozycja, [...(cofniete.get(z.pozycja) ?? []), z.nr]);
  if (cofniete.size && !doZapisu.length) {
    // usuwanie po terminie nie zgłasza błędu, tylko niczego nie usuwa
    const { data: otwarty, error: b } = await supabase.rpc("wpis_otwarty", { p_log: id });
    if (b) return { blad: "Nie udało się zapisać treningu.", kod: 503 };
    if (!otwarty) return { zamkniety: true, blad: "Minął czas na wpisy do tego treningu.", kod: 422 };
  }
  for (const [pozycja, nry] of cofniete) {
    const { error: b } = await supabase.from("set_logs").delete().eq("workout_log_id", id).eq("session_exercise_id", pozycja).in("set_no", nry);
    if (b) return { blad: "Nie udało się zapisać treningu.", kod: 503 };
  }
  if (d.zakonczony !== undefined) {
    const { data, error: b } = await supabase.from("workout_logs").update({ status: d.zakonczony ? "zakonczony" : "w_trakcie" }).eq("id", id).select("id");
    if (b) return { blad: "Nie udało się zakończyć treningu.", kod: 503 };
    if (!data?.length) return { zamkniety: true, blad: "Minął czas na wpisy do tego treningu.", kod: 422 };
  }
  return { ok: true, odrzucone, czas: new Date().toISOString() };
}
