import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { nazwyOsob } from "@/lib/czat";
import { dataPL, STREFA } from "@/lib/daty";
import { imieNazwisko } from "@/lib/format";
import { trenerzyGlowni } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/admin";
import { wersjaZgody } from "@/lib/zgody";
import { czekaNaTrenera, czekaNaZawodnika, ocenaZWpisu, type DaneOceny, type OdpowiedzWpisu, type RozmowaTreningu, type SladRozmowy, type UwagaDoOdpowiedzi, type ZgodaOceny } from "./ocena";
import { kluczSesji } from "./trening";

// `supabase` to klient zalogowanej osoby, więc o tym, czyje oceny widać, decyduje RLS.

export interface WierszRozmowy {
  id: number;
  author_id: string;
  body: string;
  created_at: string;
}
const kiedy = (t: string) => new Date(t).toLocaleString("pl-PL", { timeZone: STREFA, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Wypowiedzi z imieniem autora, od najstarszej. */
export async function doOdpowiedzi(wiersze: WierszRozmowy[], zawodnik: string): Promise<OdpowiedzWpisu[]> {
  const nazwy = await nazwyOsob(wiersze.map((x) => x.author_id));
  return [...wiersze]
    .sort((a, b) => a.id - b.id)
    .map((x) => ({ id: x.id, autor: nazwy[x.author_id] ?? "Trener", odZawodnika: x.author_id === zawodnik, tresc: x.body, kiedy: kiedy(x.created_at) }));
}

/** Zgoda zdrowotna w wersji, która mówi też o trenerze motorycznym. */
export async function zgodaOceny(supabase: SupabaseClient, zawodnik: string): Promise<ZgodaOceny> {
  const { data } = await supabase.from("current_consents").select("granted, document_version").eq("user_id", zawodnik).eq("type", "health_data").limit(1);
  const z = data?.[0];
  return !z?.granted ? "brak" : z.document_version === wersjaZgody("health_data") ? "jest" : "stara";
}

/** Ocena i rozmowa pod treningiem zawodnika; null, dopóki trening nie dotarł na serwer. */
export async function wczytajOceneSesji(supabase: SupabaseClient, zawodnik: string, sesja: string, tydzien: number): Promise<DaneOceny | null> {
  const [{ data: w }, zgoda] = await Promise.all([
    supabase
      .from("workout_logs")
      .select("id, feeling, rpe, athlete_note, log_comments(id, author_id, body, created_at), log_reads(user_id, read_at)")
      .eq("athlete_id", zawodnik)
      .eq("program_session_id", sesja)
      .eq("week_no", tydzien)
      .maybeSingle(),
    zgodaOceny(supabase, zawodnik),
  ]);
  if (!w) return null;
  const wpisy = (w.log_comments ?? []) as WierszRozmowy[];
  const [{ data: otwarty }, odpowiedzi] = await Promise.all([supabase.rpc("wpis_otwarty", { p_log: w.id }), doOdpowiedzi(wpisy, zawodnik)]);
  const przeczytane = ((w.log_reads ?? []) as { user_id: string; read_at: string }[]).find((x) => x.user_id === zawodnik)?.read_at ?? null;
  return {
    wpis: w.id as string,
    ocena: ocenaZWpisu(w),
    odpowiedzi,
    otwarta: otwarty === true,
    nieprzeczytane: czekaNaZawodnika({ zawodnik, uwaga: null, wpisy: wpisy.map((x) => ({ autor: x.author_id, kiedy: x.created_at })), przeczytane }),
    zgoda,
  };
}

/** Treningi zawodnika z odpowiedzią trenera, której jeszcze nie otworzył; klucz z `kluczSesji`. */
export async function noweOdpowiedzi(supabase: SupabaseClient, zawodnik: string): Promise<Map<string, { sesja: string; tydzien: number; nazwa: string }>> {
  const od = new Date(Date.now() - 60 * 86400_000).toISOString();
  const { data } = await supabase
    .from("log_comments")
    .select("author_id, created_at, workout_logs!inner(athlete_id, program_session_id, week_no, program_sessions(label, programs(name)), log_reads(user_id, read_at))")
    .eq("workout_logs.athlete_id", zawodnik)
    .neq("author_id", zawodnik)
    .gte("created_at", od)
    .order("created_at", { ascending: false })
    .limit(50);
  const wynik = new Map<string, { sesja: string; tydzien: number; nazwa: string }>();
  for (const x of (data ?? []) as unknown as {
    author_id: string;
    created_at: string;
    workout_logs: { program_session_id: string; week_no: number; program_sessions: { label: string; programs: { name: string } | null } | null; log_reads: { user_id: string; read_at: string }[] };
  }[]) {
    const l = x.workout_logs;
    const przeczytane = l.log_reads?.find((r) => r.user_id === zawodnik)?.read_at ?? null;
    if (!czekaNaZawodnika({ zawodnik, uwaga: null, wpisy: [{ autor: x.author_id, kiedy: x.created_at }], przeczytane })) continue;
    const klucz = kluczSesji(l.program_session_id, l.week_no);
    if (!wynik.has(klucz)) wynik.set(klucz, { sesja: l.program_session_id, tydzien: l.week_no, nazwa: [l.program_sessions?.programs?.name, l.program_sessions?.label].filter(Boolean).join(" · ") });
  }
  return wynik;
}

/* ------------------------------ Trenerzy ------------------------------ */

export interface WpisZRozmowa {
  id: string;
  athlete_id: string;
  feeling: number | null;
  rpe: number | null;
  athlete_note: string | null;
  note_at: string | null;
  log_comments: WierszRozmowy[];
  /** RLS pokazuje tylko własny znacznik */
  log_reads: { read_at: string }[];
}
export const sladRozmowy = (w: Pick<WpisZRozmowa, "athlete_id" | "note_at" | "log_comments" | "log_reads">): SladRozmowy => ({
  zawodnik: w.athlete_id,
  uwaga: w.note_at,
  wpisy: (w.log_comments ?? []).map((x) => ({ autor: x.author_id, kiedy: x.created_at })),
  przeczytane: w.log_reads?.[0]?.read_at ?? null,
});
const POLA_ROZMOWY = "id, athlete_id, feeling, rpe, athlete_note, note_at, log_comments(id, author_id, body, created_at), log_reads(read_at)";

export async function wczytajRozmoweTrenera(supabase: SupabaseClient, wpis: string): Promise<RozmowaTreningu | null> {
  const { data } = await supabase.from("workout_logs").select(POLA_ROZMOWY).eq("id", wpis).maybeSingle();
  const w = data as unknown as WpisZRozmowa | null;
  return w && { ocena: ocenaZWpisu(w), odpowiedzi: await doOdpowiedzi(w.log_comments ?? [], w.athlete_id), czeka: czekaNaTrenera(sladRozmowy(w)) };
}

/** Zawodnicy z aktywnym trenerem motorycznym → jego (ich) identyfikatory. */
export async function trenerzyMotoryczni(zawodnicy?: string[]): Promise<Map<string, string[]>> {
  const admin = createAdminClient();
  let q = admin.from("sc_assignments").select("athlete_id, sc_coach_id");
  if (zawodnicy) q = q.in("athlete_id", zawodnicy);
  const [{ data: p }, { data: aktywni }] = await Promise.all([q, admin.from("profiles").select("id").eq("role", "sc_coach").eq("is_active", true)]);
  const id = new Set((aktywni ?? []).map((x) => x.id as string));
  const w = new Map<string, string[]>();
  for (const x of p ?? []) if (id.has(x.sc_coach_id as string)) w.set(x.athlete_id as string, [...(w.get(x.athlete_id as string) ?? []), x.sc_coach_id as string]);
  return w;
}
/** Uwagi czyta trener motoryczny, a gdy zawodnik go nie ma – trener główny. */
export async function adresaciUwagi(zawodnik: string): Promise<{ ids: string[]; url: string }> {
  const ids = (await trenerzyMotoryczni([zawodnik])).get(zawodnik);
  return ids ? { ids, url: "/motoryczny#uwagi" } : { ids: await trenerzyGlowni(), url: "/trener/silownia#uwagi" };
}

/** Uwagi z ostatnich 60 dni bez odpowiedzi, od najstarszej. `pomin` = zawodnicy, którymi zajmuje się kto inny. */
export async function uwagiBezOdpowiedzi(supabase: SupabaseClient, pomin?: Pick<Map<string, unknown>, "has">): Promise<UwagaDoOdpowiedzi[]> {
  const od = new Date(Date.now() - 60 * 86400_000).toISOString();
  const { data } = await supabase
    .from("workout_logs")
    .select(`${POLA_ROZMOWY}, week_no, performed_at, profiles!workout_logs_athlete_id_fkey(first_name, last_name, email), program_sessions(label, program_id, programs(name))`)
    .gte("performed_at", od)
    .order("performed_at")
    .limit(1000);
  const wpisy = ((data ?? []) as unknown as (WpisZRozmowa & {
    week_no: number;
    performed_at: string;
    profiles: { first_name: string | null; last_name: string | null; email: string } | null;
    program_sessions: { label: string; program_id: string; programs: { name: string } | null } | null;
  })[]).filter((w) => !pomin?.has(w.athlete_id) && czekaNaTrenera(sladRozmowy(w)));
  return Promise.all(
    wpisy.map(async (w) => ({
      wpis: w.id,
      zawodnik: w.profiles ? imieNazwisko(w.profiles) : "Zawodnik",
      program: w.program_sessions?.program_id ?? "",
      trening: `${[w.program_sessions?.programs?.name, w.program_sessions?.label].filter(Boolean).join(" · ")}, tydzień ${w.week_no}`,
      dzien: dataPL(new Intl.DateTimeFormat("en-CA", { timeZone: STREFA }).format(new Date(w.performed_at)), { weekday: "short", day: "numeric", month: "short" }),
      ocena: ocenaZWpisu(w),
      odpowiedzi: await doOdpowiedzi(w.log_comments ?? [], w.athlete_id),
      czeka: true,
    }))
  );
}
