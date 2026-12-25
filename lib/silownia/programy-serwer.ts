import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { dzisiaj } from "@/lib/daty";
import { usunZIntervals } from "@/lib/plan/wysylka";
import { kluczSesji } from "./trening";
import { stanySesji } from "./wyniki-serwer";
import { aktualneMaksima, listaSesji, type DaneWidoku, type Maksimum, type Program, type Sesja, type StatusProgramu } from "./programy";

// Odczyt programów i ich sesji w kalendarzu. `supabase` to klient zalogowanej osoby,
// więc o tym, co widać i co można zmienić, decyduje RLS.

const POLA_PROGRAMU = `id, athlete_id, source_template_id, name, goal, notes, cycle_weeks, status, start_date, updated_at,
  program_sessions(id, label, position, warmup_template_id, minutes, tss, weekday, archived_at,
    session_exercises(id, position, superset_group, exercise_id, sets, reps_min, reps_max, unit, per_side, tempo, rest_min_s, rest_max_s, note, load_unit, retired_at,
      week_targets(week_no, target_load, target_pct, target_rpe, sets, reps_min, reps_max)))`;

type Surowy = Record<string, unknown>;
const poKolei = (a: Surowy, b: Surowy) => (a.position as number) - (b.position as number);

function program(w: Surowy): Program {
  const { program_sessions, ...reszta } = w;
  return {
    ...(reszta as unknown as Omit<Program, "sesje">),
    sesje: ((program_sessions ?? []) as Surowy[])
      .filter((s) => !s.archived_at)
      .sort(poKolei)
      .map(
        (s) =>
          ({
            id: s.id,
            label: s.label,
            warmup_template_id: s.warmup_template_id,
            minutes: s.minutes,
            tss: s.tss,
            weekday: s.weekday,
            pozycje: ((s.session_exercises ?? []) as Surowy[])
              .filter((e) => !e.retired_at)
              .sort(poKolei)
              .map(({ week_targets, retired_at: _r, position: _p, ...e }) => ({ ...e, cele: ((week_targets ?? []) as Surowy[]).sort((a, b) => (a.week_no as number) - (b.week_no as number)) })),
          }) as unknown as Sesja
      ),
  };
}

export async function wczytajProgram(supabase: SupabaseClient, id: string): Promise<Program | null> {
  const { data } = await supabase.from("programs").select(POLA_PROGRAMU).eq("id", id).maybeSingle();
  return data ? program(data as unknown as Surowy) : null;
}

export interface SkrotProgramu {
  id: string;
  athlete_id: string | null;
  name: string;
  goal: string | null;
  cycle_weeks: number;
  status: StatusProgramu;
  start_date: string | null;
  updated_at: string;
  sesje: { label: string; cwiczen: number }[];
}
export async function wczytajSkroty(supabase: SupabaseClient): Promise<{ lista: SkrotProgramu[]; blad: boolean }> {
  const { data, error } = await supabase
    .from("programs")
    .select("id, athlete_id, name, goal, cycle_weeks, status, start_date, updated_at, program_sessions(label, position, archived_at, session_exercises(id, retired_at))")
    .order("updated_at", { ascending: false })
    .limit(500);
  return {
    blad: !!error,
    lista: ((data ?? []) as unknown as Surowy[]).map(({ program_sessions, ...p }) => ({
      ...(p as unknown as Omit<SkrotProgramu, "sesje">),
      sesje: ((program_sessions ?? []) as Surowy[])
        .filter((s) => !s.archived_at)
        .sort(poKolei)
        .map((s) => ({ label: s.label as string, cwiczen: ((s.session_exercises ?? []) as Surowy[]).filter((e) => !e.retired_at).length })),
    })),
  };
}

export async function wczytajMaksima(supabase: SupabaseClient, zawodnicy: string[]): Promise<Maksimum[]> {
  if (!zawodnicy.length) return [];
  const { data } = await supabase.from("exercise_maxes").select("id, athlete_id, exercise_id, max_kg, from_load, from_reps, day").in("athlete_id", zawodnicy).order("day", { ascending: false }).limit(2000);
  return (data ?? []) as Maksimum[];
}

/** Nazwy ćwiczeń, rozgrzewki i maksima potrzebne do rozpisania sesji. */
export async function daneWidoku(supabase: SupabaseClient, zawodnicy: string[]): Promise<(zawodnik: string) => DaneWidoku> {
  const [{ data: cw }, { data: roz }, maksima] = await Promise.all([
    supabase.from("exercises").select("id, name, name_pl"),
    supabase.from("warmup_templates").select("id, warmup_items(position, exercise_id, quantity, tempo, note)"),
    wczytajMaksima(supabase, zawodnicy),
  ]);
  const cwiczenia = new Map(((cw ?? []) as { id: string; name: string; name_pl: string | null }[]).map((c) => [c.id, c]));
  const rozgrzewki = new Map(((roz ?? []) as unknown as Surowy[]).map((r) => [r.id as string, { pozycje: ((r.warmup_items ?? []) as Surowy[]).sort(poKolei) as never }]));
  return (z) => ({
    cwiczenia,
    rozgrzewki,
    maksima: new Map([...aktualneMaksima(maksima.filter((m) => m.athlete_id === z))].map(([id, m]) => [id, m.max_kg])),
  });
}

export interface SesjaWPlanie {
  id: string;
  athlete_id: string;
  day: string;
  program_session_id: string;
  program_week: number;
  intervals_event_id: string | null;
}
/** Sesje z kalendarza od podanego dnia, których zawodnik jeszcze nie zaczął. */
export async function przyszleSesje(supabase: SupabaseClient, sesje: string[], od = dzisiaj()): Promise<SesjaWPlanie[]> {
  if (!sesje.length) return [];
  // Porcjami, bo jedno zapytanie zwraca najwyżej 1000 wierszy (30 sesji × 26 tygodni)
  const porcje = Array.from({ length: Math.ceil(sesje.length / 30) }, (_, i) => sesje.slice(i * 30, i * 30 + 30));
  const wyniki = await Promise.all(
    porcje.map((p) => supabase.from("plan_items").select("id, athlete_id, day, program_session_id, program_week, intervals_event_id").in("program_session_id", p).gte("day", od))
  );
  if (wyniki.some((w) => w.error)) throw new Error("Nie udało się wczytać sesji z kalendarza.");
  const wszystkie = wyniki.flatMap((w) => (w.data ?? []) as SesjaWPlanie[]);
  const zaczete = await stanySesji(supabase, wszystkie.map((x) => x.program_session_id));
  const lista = wszystkie.filter((x) => !zaczete.has(kluczSesji(x.program_session_id, x.program_week)));
  const dzis = lista.filter((x) => x.day <= dzisiaj()).map((x) => x.id);
  if (!dzis.length) return lista;
  // tylko sprawdzenie, czy trening jest zrobiony – trener motoryczny nie ma wglądu w aktywności
  const { data: akt } = await createAdminClient().from("activities").select("app_plan_id").in("app_plan_id", dzis);
  const zrobione = new Set((akt ?? []).map((a) => a.app_plan_id as string));
  return lista.filter((x) => !zrobione.has(x.id));
}

/** Usuwa sesje z kalendarza, także z intervals.icu. Zwraca komunikat, gdy coś trzeba usunąć ręcznie. */
export async function usunZPlanu(supabase: SupabaseClient, lista: SesjaWPlanie[]): Promise<{ blad?: string; uwaga?: string }> {
  if (!lista.length) return {};
  const { error } = await supabase.from("plan_items").delete().in("id", lista.map((x) => x.id));
  if (error) return { blad: "Nie udało się usunąć sesji z kalendarza." };
  const wyslane = lista.filter((x) => x.intervals_event_id);
  let zle = 0;
  for (let i = 0; i < wyslane.length; i += 6) {
    const w = await Promise.all(wyslane.slice(i, i + 6).map((x) => usunZIntervals(x.athlete_id, x.intervals_event_id)));
    zle += w.filter(Boolean).length;
  }
  return zle ? { uwaga: `W intervals.icu trzeba ręcznie usunąć treningi: ${zle}.` } : {};
}

/** Po zmianie maksimum lub rozgrzewki: na nowo rozpisuje przyszłe sesje aktywnych programów. */
export async function odswiezSesje(supabase: SupabaseClient, co: { zawodnik?: string; rozgrzewka?: string }): Promise<number> {
  let q = supabase.from("programs").select(POLA_PROGRAMU).eq("status", "aktywny").eq("is_template", false);
  if (co.zawodnik) q = q.eq("athlete_id", co.zawodnik);
  const { data } = await q;
  const programy = ((data ?? []) as unknown as Surowy[]).map(program).filter((p) => !co.rozgrzewka || p.sesje.some((s) => s.warmup_template_id === co.rozgrzewka));
  if (!programy.length) return 0;
  const [widok, wPlanie] = await Promise.all([
    daneWidoku(supabase, [...new Set(programy.map((p) => p.athlete_id!))]),
    przyszleSesje(supabase, programy.flatMap((p) => p.sesje.map((s) => s.id!))),
  ]);
  let ile = 0;
  for (const p of programy) {
    const dane = widok(p.athlete_id!);
    const plan = wPlanie.flatMap((x) => {
      const s = p.sesje.find((y) => y.id === x.program_session_id);
      return s ? [{ id: x.id, sesja_id: s.id, exercises: listaSesji(s, x.program_week, dane) }] : [];
    });
    if (!plan.length) continue;
    const { error } = await supabase.rpc("zapisz_sesje_programu", { p_program: p.id, p_plan: plan });
    if (!error) ile += plan.length;
  }
  return ile;
}
