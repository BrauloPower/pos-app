"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { imieNazwisko, requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { parsujCwiczenia } from "@/lib/plan/cwiczenia";
import { parsujKroki, podsumuj, poprawneReczne, type Reczne } from "@/lib/plan/kroki";
import { SPORTY_MOTORYCZNE } from "@/lib/plan/motoryczny";
import { usunZIntervals, wyslijPlanTygodnia } from "@/lib/plan/wysylka";
import { kwotaPL, powiadomOOplatach } from "@/lib/platnosci";
import { powiadom } from "@/lib/push";

// Akcje trenera motorycznego. Zapytania idą na jego koncie, więc RLS przepuszcza
// tylko treningi motoryczne i tylko przypisanych zawodników.

export type Wynik = { ok?: string; blad?: string; id?: string };

const DZIEN = /^\d{4}-\d{2}-\d{2}$/;
const dzienPL = (d: string) => d.split("-").reverse().slice(0, 2).join(".");

export interface DaneMotoryczne {
  id?: string | null;
  zawodnicy: string[]; // nowy trening można dodać kilku zawodnikom naraz
  day: string;
  sport: string;
  name: string;
  description?: string | null;
  steps?: unknown;
  exercises?: unknown;
  reczne?: Reczne | null;
}

function odswiez() {
  revalidatePath("/motoryczny", "layout");
  revalidatePath("/trener/kalendarz");
  revalidatePath("/zawodnik/plan");
}

export async function zapiszMotoryczny(d: DaneMotoryczne): Promise<Wynik> {
  const ja = await requireRole("sc_coach");
  const name = String(d.name ?? "").trim().slice(0, 120);
  if (!DZIEN.test(d.day)) return { blad: "Niepoprawna data." };
  if (!name) return { blad: "Podaj nazwę treningu." };
  const steps = parsujKroki(d.steps);
  const suma = podsumuj(steps);
  const r = poprawneReczne(d.reczne);
  const wiersz = {
    day: d.day,
    sport: (SPORTY_MOTORYCZNE as readonly string[]).includes(d.sport) ? d.sport : "WeightTraining",
    name,
    description: (d.description ?? "").trim().slice(0, 4000) || null,
    steps,
    exercises: parsujCwiczenia(d.exercises),
    duration_secs: r.sekundy ?? (suma.sekundy || null),
    tss_est: r.tss ?? (suma.tss || null),
  };
  const supabase = await createClient();

  if (d.id) {
    // Ćwiczenia sesji z programu zmienia się w programie, żeby plan i program się nie rozjechały
    const { data: stary } = await supabase.from("plan_items").select("sport, exercises, program_session_id").eq("id", d.id).maybeSingle();
    if (!stary) return { blad: "Nie znaleziono treningu." };
    const zProgramu = stary.program_session_id ? { sport: stary.sport, exercises: stary.exercises } : {};
    const { data, error } = await supabase.from("plan_items").update({ ...wiersz, ...zProgramu, updated_at: new Date().toISOString() }).eq("id", d.id).select("id");
    if (error || !data?.length) return { blad: "Nie udało się zapisać treningu." };
    odswiez();
    return { ok: "Zapisano.", id: d.id };
  }

  const ids = Array.from(new Set(d.zawodnicy)).slice(0, 40);
  if (!ids.length) return { blad: "Wybierz zawodnika." };
  const { error } = await supabase
    .from("plan_items")
    .insert(ids.map((athlete_id) => ({ ...wiersz, athlete_id, motor: true, created_by: ja.id, sort: 50 })));
  if (error) return { blad: "Nie udało się dodać treningu." };
  odswiez();
  return { ok: ids.length > 1 ? `Dodano trening zawodnikom: ${ids.length}.` : "Dodano trening." };
}

export async function usunMotoryczny(id: string): Promise<Wynik> {
  await requireRole("sc_coach");
  const supabase = await createClient();
  const { data: p } = await supabase.from("plan_items").select("athlete_id, intervals_event_id").eq("id", id).maybeSingle();
  if (!p) return { blad: "Nie znaleziono treningu." };
  const { error } = await supabase.from("plan_items").delete().eq("id", id);
  if (error) return { blad: "Nie udało się usunąć." };
  const b = await usunZIntervals(p.athlete_id as string, p.intervals_event_id as string | null);
  odswiez();
  return b ? { blad: b } : { ok: "Usunięto." };
}

/** Wysyła do intervals.icu (i na zegarek) treningi motoryczne z tygodnia. */
export async function wyslijMotoryczne(athleteId: string, dzien: string): Promise<Wynik> {
  await requireRole("sc_coach");
  if (!DZIEN.test(dzien)) return { blad: "Niepoprawna data." };
  const supabase = await createClient();
  const { data: moj } = await supabase.from("profiles").select("id").eq("id", athleteId).eq("role", "athlete").maybeSingle();
  if (!moj) return { blad: "Ten zawodnik nie jest do Ciebie przypisany." };
  const w = await wyslijPlanTygodnia(supabase, athleteId, dzien);
  if ("blad" in w) return { blad: w.blad.replace(" (Ustawienia → intervals.icu)", " – trening widzi w aplikacji") };
  if (!w.ile) return { ok: "Wszystko jest już wysłane." };
  odswiez();
  after(() =>
    powiadom([athleteId], "plan", {
      title: "Trening motoryczny",
      body: `Nowy lub zmieniony plan na tydzień od ${dzienPL(w.pon)}.`,
      url: `/zawodnik/plan?w=${w.pon}`,
      tag: `motor-${w.pon}`,
    })
  );
  return { ok: `Wysłano do intervals.icu: ${w.ile}.` };
}

/* ------------------------------ Trening 1/1 ------------------------------ */

/** Błędy zgłoszone przez funkcję w bazie są po polsku; pozostałych nie pokazujemy. */
const opisBledu = (e: { code?: string; message: string }, inny: string) => (e.code === "P0001" ? e.message : inny);

export async function dodajTrening1na1(_: Wynik, fd: FormData): Promise<Wynik> {
  const ja = await requireRole("sc_coach");
  const athleteId = String(fd.get("athlete_id") ?? "");
  const itemId = String(fd.get("item_id") ?? "");
  const dzien = String(fd.get("day") ?? "");
  if (!athleteId || !itemId || !DZIEN.test(dzien)) return { blad: "Wybierz zawodnika i dzień treningu." };
  const { data: id, error } = await (await createClient()).rpc("dodaj_trening_1na1", { p_athlete: athleteId, p_item: itemId, p_day: dzien });
  if (error || !id) return { blad: error ? opisBledu(error, "Nie udało się dodać treningu.") : "Nie udało się dodać treningu." };
  after(async () => {
    const admin = createAdminClient();
    const [{ data: c }, { data: z }, { data: glowni }] = await Promise.all([
      admin.from("charges").select("title, amount").eq("id", id as string).maybeSingle(),
      admin.from("profiles").select("first_name, last_name, email").eq("id", athleteId).maybeSingle(),
      admin.from("profiles").select("id").eq("role", "head_coach").eq("is_active", true),
    ]);
    if (!c || !z) return;
    await Promise.all([
      powiadomOOplatach(admin, [id as string]),
      powiadom((glowni ?? []).map((x) => x.id as string), "alerty", {
        title: "Trening 1/1 do zapłaty",
        body: `${imieNazwisko(z as never)}: ${c.title} – ${kwotaPL(c.amount as number)} (${imieNazwisko(ja)})`,
        url: `/trener/platnosci?t=naleznosci&z=${athleteId}`,
        tag: `1na1-${id}`,
      }),
    ]);
  });
  revalidatePath("/motoryczny/platnosci");
  revalidatePath("/trener/platnosci");
  revalidatePath("/zawodnik/pakiet");
  return { ok: "Dodano do zapłaty. Zawodnik i trener główny już to widzą." };
}

export async function wycofajTrening1na1(id: string): Promise<Wynik> {
  await requireRole("sc_coach");
  const { data, error } = await (await createClient()).rpc("wycofaj_trening_1na1", { p_id: id });
  if (error || data !== true) return { blad: "Tego treningu nie można już wycofać. Napisz do trenera głównego." };
  revalidatePath("/motoryczny/platnosci");
  revalidatePath("/trener/platnosci");
  revalidatePath("/zawodnik/pakiet");
  return { ok: "Wycofano." };
}
