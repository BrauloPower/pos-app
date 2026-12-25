import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dzisiaj, STREFA } from "@/lib/daty";
import { createAdminClient } from "@/lib/supabase/admin";
import { czekaNaTrenera, ocenaZWpisu } from "./ocena";
import { doOdpowiedzi, sladRozmowy, type WpisZRozmowa } from "./ocena-serwer";
import { kluczSesji } from "./trening";
import { aktualneWersje, sesjaZrobiona, wykonaneSesje, type Nagranie, type SeriaWyniku, type SesjaZPlanu, type StanSesji, type StatusSesji, type WykonanieSilowe, type WynikiProgramu, type WynikTreningu } from "./wyniki";

// `supabase` to klient zalogowanej osoby, więc o tym, czyje wyniki widać, decyduje RLS.

export const dzienWPolsce = (t: string) => new Intl.DateTimeFormat("en-CA", { timeZone: STREFA }).format(new Date(t));
/** Adres zapytania ma ograniczoną długość, więc długie listy idą porcjami. */
async function porcjami<T>(lista: string[], pobierz: (p: string[]) => PromiseLike<{ data: unknown }>): Promise<T[]> {
  const w = await Promise.all(Array.from({ length: Math.ceil(lista.length / 100) }, (_, i) => pobierz(lista.slice(i * 100, i * 100 + 100))));
  return w.flatMap((x) => (x.data ?? []) as T[]);
}

/** Sesje, które zawodnik już zaczął; klucz z `kluczSesji`. */
export async function stanySesji(supabase: SupabaseClient, sesje: (string | null)[]): Promise<Map<string, StanSesji>> {
  const id = [...new Set(sesje.filter((x): x is string => !!x))];
  const wpisy = await porcjami<{ program_session_id: string; week_no: number; status: StatusSesji; performed_at: string; set_logs: unknown[] } & WpisZRozmowa>(id, (p) =>
    supabase.from("workout_logs").select("id, athlete_id, program_session_id, week_no, status, performed_at, feeling, rpe, athlete_note, note_at, set_logs(set_no), log_comments(author_id, created_at), log_reads(read_at)").in("program_session_id", p)
  );
  return new Map(wpisy.map((l) => [kluczSesji(l.program_session_id, l.week_no), { status: l.status, serie: l.set_logs?.length ?? 0, dzien: dzienWPolsce(l.performed_at), ocena: ocenaZWpisu(l), uwagi: { wpis: l.id, ocena: ocenaZWpisu(l), odpowiedzi: l.log_comments?.length ?? 0, czeka: czekaNaTrenera(sladRozmowy(l)) } }]));
}

/** Zrobione sesje siłowe w podanych dniach; klucz to id pozycji planu. `zSeriami` dolicza serie z planu. */
export async function wykonaniaSilowe(supabase: SupabaseClient, zakres: { od: string; do: string; zawodnik?: string; zSeriami?: boolean }): Promise<Map<string, WykonanieSilowe>> {
  const dzis = dzisiaj();
  let q = supabase
    .from("plan_items")
    .select(`id, athlete_id, day, duration_secs, tss_est, program_session_id, program_week${zakres.zSeriami ? ", exercises" : ""}`)
    .not("program_session_id", "is", null)
    .gte("day", zakres.od)
    .lte("day", zakres.do);
  if (zakres.zawodnik) q = q.eq("athlete_id", zakres.zawodnik);
  const { data } = await q;
  const plan = (data ?? []) as unknown as SesjaZPlanu[];
  if (!plan.length) return new Map();
  const stany = await stanySesji(supabase, plan.map((p) => p.program_session_id));
  const stan = (p: SesjaZPlanu) => stany.get(kluczSesji(p.program_session_id, p.program_week));
  const zrobione = plan.filter((p) => sesjaZrobiona(stan(p), p.day, dzis));
  if (!zrobione.length) return new Map();
  // Trener motoryczny nie ma wglądu w aktywności. Z nagrań bierzemy tylko siłownię z dni tych sesji, a z niej czas i TSS.
  const admin = createAdminClient();
  const pola = "id, athlete_id, day, sport, moving_time, training_load, plan_id, app_plan_id";
  const dni = [...new Set(zrobione.flatMap((p) => [p.day, stan(p)!.dzien]))];
  const osoby = [...new Set(zrobione.map((p) => p.athlete_id))];
  const [polaczone, zDni] = await Promise.all([
    porcjami<Nagranie>(zrobione.map((p) => p.id), (p) => admin.from("activities").select(pola).in("app_plan_id", p)),
    porcjami<Nagranie>(dni, (p) => admin.from("activities").select(pola).in("athlete_id", osoby).in("day", p).is("app_plan_id", null)),
  ]);
  return wykonaneSesje(zrobione, stany, [...polaczone, ...zDni], dzis);
}

/* ------------------------------ Wyniki obok programu ------------------------------ */

interface Seria {
  session_exercise_id: string;
  exercise_id: string;
  set_no: number;
  reps: number | null;
  load_kg: number | null;
  seconds: number | null;
  meters: number | null;
}
interface Wpis extends WpisZRozmowa {
  program_session_id: string;
  week_no: number;
  performed_at: string;
  status: StatusSesji;
  set_logs: Seria[];
}
const seria = (s: Seria): SeriaWyniku => ({
  cw: s.exercise_id,
  nr: s.set_no,
  ciezar: s.load_kg === null ? null : Number(s.load_kg),
  ...(s.seconds !== null ? { ile: Number(s.seconds), unit: "seconds" as const } : s.meters !== null ? { ile: Number(s.meters), unit: "meters" as const } : { ile: s.reps === null ? null : Number(s.reps), unit: "reps" as const }),
});
const POLA_WPISU = "id, athlete_id, program_session_id, week_no, performed_at, status, feeling, rpe, athlete_note, note_at, log_comments(id, author_id, body, created_at), log_reads(read_at), set_logs(session_exercise_id, exercise_id, set_no, reps, load_kg, seconds, meters)";

export async function wczytajWyniki(supabase: SupabaseClient, program: string, zawodnik: string): Promise<WynikiProgramu> {
  const [{ data: sesje }, { data: najnowsze }] = await Promise.all([
    supabase.from("program_sessions").select("id, session_exercises(id, position, exercise_id, replaces_id)").eq("program_id", program),
    supabase.from("workout_logs").select(POLA_WPISU).eq("athlete_id", zawodnik).order("performed_at", { ascending: false }).limit(40),
  ]);
  const wiersze = ((sesje ?? []) as unknown as { session_exercises: { id: string; position: number; exercise_id: string; replaces_id: string | null }[] }[]).flatMap((s) => s.session_exercises ?? []);
  const wpisy = await porcjami<Wpis>((sesje ?? []).map((s) => s.id as string), (p) => supabase.from("workout_logs").select(POLA_WPISU).in("program_session_id", p));

  const wersja = aktualneWersje(wiersze);
  const kolejnosc = new Map(wiersze.map((w) => [w.id, w.position]));
  const odpowiedzi = new Map(await Promise.all(wpisy.map(async (l) => [l.id, await doOdpowiedzi(l.log_comments ?? [], zawodnik)] as const)));
  const treningi: WynikTreningu[] = wpisy
    .sort((a, b) => (a.performed_at < b.performed_at ? 1 : -1))
    .map((l) => {
      const grupy = new Map<string, Seria[]>();
      for (const s of l.set_logs) grupy.set(s.session_exercise_id, [...(grupy.get(s.session_exercise_id) ?? []), s]);
      return {
        id: l.id,
        sesja: l.program_session_id,
        tydzien: l.week_no,
        dzien: dzienWPolsce(l.performed_at),
        status: l.status,
        ocena: ocenaZWpisu(l),
        odpowiedzi: odpowiedzi.get(l.id) ?? [],
        czeka: czekaNaTrenera(sladRozmowy(l)),
        pozycje: [...grupy]
          .sort(([a], [b]) => (kolejnosc.get(a) ?? 99) - (kolejnosc.get(b) ?? 99))
          .map(([id, s]) => ({
            wiersz: wersja.get(id) ?? id,
            cw: wiersze.find((w) => w.id === id)?.exercise_id ?? s[0].exercise_id,
            serie: s.sort((a, b) => a.set_no - b.set_no).map(seria),
          })),
      };
    });

  const ostatnio: WynikiProgramu["ostatnio"] = {};
  for (const l of (najnowsze ?? []) as unknown as Wpis[]) {
    for (const cw of new Set(l.set_logs.map((s) => s.exercise_id))) {
      ostatnio[cw] ??= { dzien: dzienWPolsce(l.performed_at), serie: l.set_logs.filter((s) => s.exercise_id === cw).sort((a, b) => a.set_no - b.set_no).map(seria) };
    }
  }
  return { treningi, ostatnio };
}
