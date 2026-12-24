"use server";

import { after } from "next/server";
import { otworzRozmowe, wyslijWiadomosc } from "@/app/czat/actions";
import { powiadom } from "@/lib/push";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dodajDni, dzisiaj, poniedzialek } from "@/lib/daty";
import { parsujCwiczenia } from "@/lib/plan/cwiczenia";
import { parsujKroki, podsumuj, poprawneReczne, reczneZBazy, SPORTY, type Reczne } from "@/lib/plan/kroki";
import { usunZIntervals, wyslijPlanTygodnia } from "@/lib/plan/wysylka";
import { daneKalendarza, type TydzienKalendarza } from "@/lib/plan/kalendarz";

export type Wynik = { ok?: string; blad?: string; id?: string };

const DZIEN = /^\d{4}-\d{2}-\d{2}$/;
const KODY_SPORTU = new Set<string>(SPORTY.map((s) => s.kod));

export interface DaneTreningu {
  id?: string | null;
  athlete_id: string;
  day: string;
  sport: string;
  name: string;
  description?: string | null;
  steps: unknown;
  exercises?: unknown;
  reczne?: Reczne | null;
  library_id?: string | null;
}

function oczysc(d: { sport: string; name: string; description?: string | null; steps: unknown; exercises?: unknown; reczne?: Reczne | null }) {
  const steps = parsujKroki(d.steps);
  const r = poprawneReczne(d.reczne);
  const s = podsumuj(steps);
  return {
    sport: KODY_SPORTU.has(d.sport) ? d.sport : "Other",
    name: String(d.name ?? "").trim().slice(0, 120),
    description: (d.description ?? "").trim().slice(0, 4000) || null,
    steps,
    exercises: parsujCwiczenia(d.exercises),
    duration_secs: r.sekundy ?? (s.sekundy || null),
    distance_m: s.metry || null,
    tss_est: r.tss ?? (s.tss || null),
  };
}

function odswiez() {
  revalidatePath("/trener/kalendarz");
  revalidatePath("/zawodnik/plan");
}

/* ---------------------------- Treningi w planie ---------------------------- */

/** Tygodnie kalendarza (przewijanie, odświeżenie po zmianie). */
export async function pobierzKalendarz(athleteId: string, odDnia: string, tygodni: number): Promise<TydzienKalendarza[]> {
  await requireRole("head_coach");
  if (!DZIEN.test(odDnia)) return [];
  return daneKalendarza(await createClient(), athleteId, poniedzialek(odDnia), Math.min(Math.max(1, tygodni), 26), dzisiaj());
}

/** Upuszczenie treningu z biblioteki na dzień. */
export async function dodajZBiblioteki(libraryId: string, athleteId: string, day: string): Promise<Wynik> {
  await requireRole("head_coach");
  const supabase = await createClient();
  const { data: b } = await supabase.from("workout_library").select("id, name, sport, description, steps, exercises, duration_secs, tss_est").eq("id", libraryId).maybeSingle();
  if (!b) return { blad: "Nie znaleziono treningu w bibliotece." };
  return zapiszTrening({
    athlete_id: athleteId,
    day,
    sport: b.sport as string,
    name: b.name as string,
    description: b.description as string | null,
    steps: b.steps,
    exercises: b.exercises,
    reczne: reczneZBazy(b.steps, b.duration_secs as number | null, b.tss_est as number | null),
    library_id: b.id as string,
  });
}

export async function zapiszTrening(d: DaneTreningu): Promise<Wynik> {
  const ja = await requireRole("head_coach");
  if (!DZIEN.test(d.day)) return { blad: "Niepoprawna data." };
  const tresc = oczysc(d);
  if (!tresc.name) return { blad: "Podaj nazwę treningu." };
  const supabase = await createClient();

  if (d.id) {
    const { data: stary } = await supabase.from("plan_items").select("athlete_id, intervals_event_id, sport, exercises, program_session_id").eq("id", d.id).maybeSingle();
    if (!stary) return { blad: "Nie znaleziono treningu." };
    const { error } = await supabase
      .from("plan_items")
      .update({ ...tresc, ...(stary.program_session_id ? { sport: stary.sport, exercises: stary.exercises } : {}), day: d.day, updated_at: new Date().toISOString() })
      .eq("id", d.id);
    if (error) return { blad: "Nie udało się zapisać treningu." };
    odswiez();
    return { ok: "Zapisano.", id: d.id };
  }

  const { data: ostatni } = await supabase
    .from("plan_items")
    .select("sort")
    .eq("athlete_id", d.athlete_id)
    .eq("day", d.day)
    .order("sort", { ascending: false })
    .limit(1);
  const { data, error } = await supabase
    .from("plan_items")
    .insert({
      ...tresc,
      athlete_id: d.athlete_id,
      day: d.day,
      sort: ((ostatni?.[0]?.sort as number | undefined) ?? -1) + 1,
      library_id: d.library_id ?? null,
      created_by: ja.id,
    })
    .select("id")
    .single();
  if (error || !data) return { blad: "Nie udało się dodać treningu." };
  odswiez();
  return { ok: "Dodano.", id: data.id as string };
}

export async function usunTreningi(ids: string[]): Promise<Wynik> {
  await requireRole("head_coach");
  if (!ids.length) return {};
  const supabase = await createClient();
  const { data } = await supabase.from("plan_items").select("id, athlete_id, intervals_event_id").in("id", ids);
  const bledy: string[] = [];
  for (const p of data ?? []) {
    const b = await usunZIntervals(p.athlete_id as string, p.intervals_event_id as string | null);
    if (b) bledy.push(b);
  }
  const { error } = await supabase.from("plan_items").delete().in("id", ids);
  odswiez();
  if (error) return { blad: "Nie udało się usunąć." };
  return bledy.length ? { blad: bledy[0] } : { ok: ids.length > 1 ? `Usunięto ${ids.length}.` : "Usunięto." };
}

/**
 * Wklejenie ze schowka. `elementy` to id treningów ze schowka i ich przesunięcie w dniach
 * względem pierwszego dnia schowka. Kopiuj = nowe treningi; wytnij = przeniesienie
 * (także do innego zawodnika), stara wersja znika z intervals.icu.
 */
export async function wklej(dane: {
  tryb: "kopiuj" | "wytnij";
  elementy: { id: string; przesuniecie: number }[];
  athlete_id: string;
  dzien: string;
}): Promise<Wynik> {
  const ja = await requireRole("head_coach");
  if (!DZIEN.test(dane.dzien) || !dane.elementy.length) return { blad: "Nic do wklejenia." };
  if (dane.elementy.length > 60) return { blad: "Za dużo treningów naraz." };
  const supabase = await createClient();
  const { data: zrodla } = await supabase
    .from("plan_items")
    .select("id, athlete_id, sport, name, description, steps, exercises, motor, duration_secs, distance_m, tss_est, library_id, intervals_event_id, sort")
    .in(
      "id",
      dane.elementy.map((e) => e.id)
    );
  const mapa = new Map((zrodla ?? []).map((z) => [z.id as string, z]));
  if (!mapa.size) return { blad: "Treningi ze schowka już nie istnieją." };

  let n = 0;
  const bledy: string[] = [];
  for (const e of dane.elementy) {
    const z = mapa.get(e.id);
    if (!z) continue;
    const dzien = dodajDni(dane.dzien, Math.max(0, Math.min(366, Math.round(e.przesuniecie))));
    if (dane.tryb === "kopiuj") {
      const { error } = await supabase.from("plan_items").insert({
        athlete_id: dane.athlete_id,
        day: dzien,
        sort: (z.sort as number) ?? 0,
        sport: z.sport,
        name: z.name,
        description: z.description,
        steps: z.steps,
        exercises: z.exercises,
        motor: z.motor,
        duration_secs: z.duration_secs,
        distance_m: z.distance_m,
        tss_est: z.tss_est,
        library_id: z.library_id,
        created_by: ja.id,
      });
      if (!error) n++;
    } else {
      const b = await usunZIntervals(z.athlete_id as string, z.intervals_event_id as string | null);
      if (b) bledy.push(b);
      const { error } = await supabase
        .from("plan_items")
        .update({
          athlete_id: dane.athlete_id,
          day: dzien,
          intervals_event_id: null,
          sent_at: null,
          sent_hash: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", e.id);
      if (!error) n++;
    }
  }
  odswiez();
  if (bledy.length) return { blad: bledy[0] };
  return { ok: `Wklejono ${n}.` };
}

/** Wysyła do intervals.icu nowe i zmienione treningi z tygodnia. */
export async function wyslijTydzien(athleteId: string, dzien: string): Promise<Wynik> {
  await requireRole("head_coach");
  if (!DZIEN.test(dzien)) return { blad: "Niepoprawna data." };
  const w = await wyslijPlanTygodnia(await createClient(), athleteId, dzien);
  if ("blad" in w) return w;
  if (!w.ile) return { ok: "Wszystko jest już wysłane." };
  odswiez();
  after(() =>
    powiadom([athleteId], "plan", {
      title: "Plan treningowy",
      body: `Trener zaktualizował plan na tydzień od ${w.pon.split("-").reverse().slice(0, 2).join(".")}.`,
      url: `/zawodnik/plan?w=${w.pon}`,
      tag: `plan-${w.pon}`,
    })
  );
  return { ok: `Wysłano do intervals.icu: ${w.ile}.` };
}

/* -------------------------------- Biblioteka ------------------------------- */

export interface DaneBiblioteki {
  id?: string | null;
  name: string;
  sport: string;
  category_id?: string | null;
  subtype_id?: string | null;
  description?: string | null;
  steps: unknown;
  exercises?: unknown;
  reczne?: Reczne | null;
}

export async function zapiszWBibliotece(d: DaneBiblioteki): Promise<Wynik> {
  const ja = await requireRole("head_coach");
  const tresc = oczysc(d);
  if (!tresc.name) return { blad: "Podaj nazwę treningu." };
  const wiersz = { ...tresc, category_id: d.category_id || null, subtype_id: d.subtype_id || null, updated_at: new Date().toISOString() };
  const supabase = await createClient();
  if (d.id) {
    const { error } = await supabase.from("workout_library").update(wiersz).eq("id", d.id);
    if (error) return { blad: "Nie udało się zapisać w bibliotece." };
    revalidatePath("/trener/biblioteka");
    return { ok: "Zapisano w bibliotece.", id: d.id };
  }
  const { data, error } = await supabase.from("workout_library").insert({ ...wiersz, created_by: ja.id }).select("id").single();
  if (error || !data) return { blad: "Nie udało się zapisać w bibliotece." };
  revalidatePath("/trener/biblioteka");
  return { ok: "Dodano do biblioteki.", id: data.id as string };
}

/** Szablony z plików (FIT, ZWO, MRC, ERG) – kroki przychodzą już przeliczone na % progu. */
export async function importujSzablony(lista: DaneBiblioteki[]): Promise<Wynik> {
  const ja = await requireRole("head_coach");
  if (!Array.isArray(lista) || !lista.length) return { blad: "Zaznacz co najmniej jeden szablon." };
  if (lista.length > 100) return { blad: "Wgraj najwyżej 100 szablonów naraz." };
  const wiersze = lista
    .map((d) => ({ ...oczysc(d), category_id: d.category_id || null, subtype_id: d.subtype_id || null, created_by: ja.id }))
    .filter((w) => w.name && w.steps.length);
  if (!wiersze.length) return { blad: "W plikach nie ma kroków treningu." };
  const { error } = await (await createClient()).from("workout_library").insert(wiersze);
  if (error) return { blad: "Nie udało się zapisać szablonów w bibliotece." };
  revalidatePath("/trener/biblioteka");
  revalidatePath("/trener/kalendarz");
  return { ok: `Szablony dodane do biblioteki: ${wiersze.length}.` };
}

export async function usunZBiblioteki(id: string): Promise<Wynik> {
  await requireRole("head_coach");
  const supabase = await createClient();
  const { error } = await supabase.from("workout_library").delete().eq("id", id);
  revalidatePath("/trener/biblioteka");
  return error ? { blad: "Nie udało się usunąć." } : { ok: "Usunięto z biblioteki." };
}

export async function zapiszKategorie(d: { id?: string | null; name: string; parent_id?: string | null }): Promise<Wynik> {
  await requireRole("head_coach");
  const name = String(d.name ?? "").trim().slice(0, 60);
  if (!name) return { blad: "Podaj nazwę." };
  const supabase = await createClient();
  const { error } = d.id
    ? await supabase.from("workout_categories").update({ name }).eq("id", d.id)
    : await supabase.from("workout_categories").insert({ name, parent_id: d.parent_id || null });
  revalidatePath("/trener/biblioteka");
  return error ? { blad: "Nie udało się zapisać kategorii." } : { ok: "Zapisano." };
}

export async function usunKategorie(id: string): Promise<Wynik> {
  await requireRole("head_coach");
  const supabase = await createClient();
  const { error } = await supabase.from("workout_categories").delete().eq("id", id);
  revalidatePath("/trener/biblioteka");
  return error ? { blad: "Nie udało się usunąć kategorii." } : { ok: "Usunięto." };
}

/* --------------------------------- Zawody --------------------------------- */

export interface DaneZawodow {
  id?: string | null;
  athlete_id: string;
  name: string;
  day: string;
  sport?: string | null;
  distance?: string | null;
  priority?: string | null;
  goal?: string | null;
}

export async function zapiszZawodyTrener(d: DaneZawodow): Promise<Wynik> {
  const ja = await requireRole("head_coach");
  const name = String(d.name ?? "").trim().slice(0, 120);
  if (!name || !DZIEN.test(d.day)) return { blad: "Podaj nazwę i datę zawodów." };
  const wiersz = {
    name,
    day: d.day,
    sport: d.sport || null,
    distance: (d.distance ?? "").trim().slice(0, 60) || null,
    priority: ["A", "B", "C"].includes(String(d.priority)) ? d.priority : null,
    goal: (d.goal ?? "").trim().slice(0, 300) || null,
    updated_at: new Date().toISOString(),
  };
  const supabase = await createClient();
  const { error } = d.id
    ? await supabase.from("races").update(wiersz).eq("id", d.id)
    : await supabase.from("races").insert({ ...wiersz, athlete_id: d.athlete_id, created_by: ja.id });
  // Zawody dodane przez trenera nie wymagają alertu; po ustaleniu priorytetu zamykamy alert „nowe zawody”.
  if (!error && d.id && wiersz.priority) {
    await supabase.from("alerts").update({ resolved_at: new Date().toISOString() }).eq("dedupe_key", `race:${d.id}`);
  }
  revalidatePath("/trener/kalendarz");
  revalidatePath("/zawodnik/plan");
  return error ? { blad: "Nie udało się zapisać zawodów." } : { ok: "Zapisano zawody." };
}

export async function usunZawody(id: string): Promise<Wynik> {
  await requireRole("head_coach");
  const supabase = await createClient();
  const { error } = await supabase.from("races").delete().eq("id", id);
  revalidatePath("/trener/kalendarz");
  revalidatePath("/zawodnik/plan");
  return error ? { blad: "Nie udało się usunąć." } : { ok: "Usunięto zawody." };
}

/* ------------------------- Komentarze i wiadomości ------------------------ */

export async function zapiszKomentarz(d: { id?: string; athlete_id: string; day: string; content: string; visible: boolean }): Promise<Wynik> {
  await requireRole("head_coach");
  const content = String(d.content ?? "").trim().slice(0, 2000);
  if (!content || !DZIEN.test(d.day)) return { blad: "Podaj dzień i treść komentarza." };
  const supabase = await createClient();
  const wiersz = { day: d.day, content, visible: d.visible === true, updated_at: new Date().toISOString() };
  const { error } = d.id ? await supabase.from("plan_comments").update(wiersz).eq("id", d.id) : await supabase.from("plan_comments").insert({ ...wiersz, athlete_id: d.athlete_id });
  odswiez();
  return error ? { blad: "Nie udało się zapisać komentarza." } : { ok: "Zapisano komentarz." };
}

export async function usunKomentarz(id: string): Promise<Wynik> {
  await requireRole("head_coach");
  const { error } = await (await createClient()).from("plan_comments").delete().eq("id", id);
  odswiez();
  return error ? { blad: "Nie udało się usunąć komentarza." } : { ok: "Usunięto komentarz." };
}

/** Wiadomość z kalendarza trafia do zwykłej rozmowy 1:1 na czacie. */
export async function wyslijZawodnikowi(athleteId: string, tresc: string): Promise<{ rozmowa?: string; blad?: string }> {
  await requireRole("head_coach");
  const r = await otworzRozmowe(athleteId);
  if (!r.id) return { blad: r.blad ?? "Nie udało się otworzyć czatu." };
  const w = await wyslijWiadomosc({ conversationId: r.id, thread: null, body: String(tresc ?? "") });
  return w.blad ? { blad: w.blad } : { rozmowa: r.id };
}
