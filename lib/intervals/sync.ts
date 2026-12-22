import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { dodajDni, dzisiaj } from "@/lib/daty";
import { IntervalsClient, klientIntervals } from "./client";
import { mapujAktywnosc, mapujInterwaly, mapujPlan, mapujWellness, liczba } from "./mapowanie";
import { analizujTrening, krokiPlanu, probkuj } from "./analiza";
import { parsujKroki, workoutDoc } from "@/lib/plan/kroki";
import { progiDla } from "@/lib/plan/progi";
import { progiZawodnika } from "@/lib/plan/progi-serwer";
import { rodzajSportu } from "@/lib/format-sport";
import { alertyNotatek, sprawdzAlerty } from "./alerty";

type Json = Record<string, unknown>;

export interface WynikSynchronizacji {
  polaczeni: number;
  zawodnicy: number;
  aktywnosci: number;
  przeanalizowane: number;
  alerty: number;
  zapytania: number;
  bledy: string[];
}

const DNI_ANALIZY = 14; // starsze treningi analizujemy dopiero przy otwarciu raportu

export async function zgody(admin: SupabaseClient, athleteId: string) {
  const { data } = await admin.from("current_consents").select("type, granted").eq("user_id", athleteId);
  const m = new Map((data ?? []).map((z) => [z.type as string, z.granted as boolean]));
  return { zdrowie: m.get("health_data") === true, cykl: m.get("cycle_phase") === true };
}

/** Pobiera szczegóły i przebiegi treningu, liczy realizację planu i zapisuje wynik. */
export async function analizujAktywnosc(
  admin: SupabaseClient,
  klient: IntervalsClient,
  activityId: string
): Promise<boolean> {
  const { data: akt } = await admin
    .from("activities")
    .select("id, athlete_id, day, sport, ftp, lthr, paired_event_id")
    .eq("id", activityId)
    .maybeSingle();
  if (!akt) return false;

  let szczegoly: Json;
  let przebiegi: Record<string, number[]> = {};
  try {
    szczegoly = await klient.aktywnosc(activityId);
    przebiegi = await klient.przebiegi(activityId);
  } catch {
    await admin.from("activities").update({ analyzed_at: new Date().toISOString() }).eq("id", activityId);
    return false;
  }
  const interwaly = mapujInterwaly(szczegoly);

  // Szczegóły treningu mają więcej pól niż lista (decoupling, EF, HRRc…) – uzupełniamy braki.
  const pelne = mapujAktywnosc(szczegoly, akt.athlete_id as string);
  const uzupelnienia: Record<string, unknown> = {};
  if (pelne) {
    for (const [k, v] of Object.entries(pelne)) {
      if (v !== null && v !== undefined && !["id", "athlete_id", "start_local", "day"].includes(k)) uzupelnienia[k] = v;
    }
  }
  const moce = (przebiegi.watts ?? []).filter((w) => Number.isFinite(w));
  if (uzupelnienia.max_watts === undefined && moce.length) uzupelnienia.max_watts = Math.max(...moce);

  // Plan: sparowany w intervals.icu albo ten sam dzień i sport
  // Plan treningu: 1) sparowany w intervals.icu, 2) plan z aplikacji z tego dnia i sportu, 3) plan z intervals.icu z tego dnia
  type PlanRow = { id: string; workout_doc: Json | null; sport?: string | null; external_id?: string | null };
  const tenSport = (s: string | null | undefined) => !akt.sport || !s || rodzajSportu(s) === rodzajSportu(akt.sport);
  let plan: PlanRow | null = null;
  let appPlanId: string | null = null;

  if (akt.paired_event_id) {
    const { data } = await admin.from("planned_workouts").select("id, workout_doc, external_id").eq("id", akt.paired_event_id).maybeSingle();
    plan = (data as PlanRow | null) ?? null;
    if (plan?.external_id?.startsWith("pos-")) appPlanId = plan.external_id.slice(4);
  }
  if (!plan) {
    const { data: app } = await admin
      .from("plan_items")
      .select("id, sport, steps, intervals_event_id")
      .eq("athlete_id", akt.athlete_id)
      .eq("day", akt.day);
    const zajete = new Set(
      ((await admin.from("activities").select("app_plan_id").eq("athlete_id", akt.athlete_id).eq("day", akt.day).neq("id", activityId)).data ?? [])
        .map((x) => x.app_plan_id as string | null)
        .filter(Boolean)
    );
    const kandydaci = (app ?? []).filter((p) => tenSport(p.sport as string) && !zajete.has(p.id as string));
    if (kandydaci.length) {
      const p = kandydaci[0];
      appPlanId = p.id as string;
      const kopia = p.intervals_event_id
        ? (await admin.from("planned_workouts").select("id, workout_doc").eq("id", p.intervals_event_id).maybeSingle()).data
        : null;
      plan = kopia
        ? (kopia as PlanRow)
        : { id: "", workout_doc: workoutDoc(parsujKroki(p.steps), progiDla(await progiZawodnika(admin, akt.athlete_id as string), p.sport as string).tempo) as Json };
    }
  }
  if (!plan) {
    const { data } = await admin
      .from("planned_workouts")
      .select("id, workout_doc, sport, external_id")
      .eq("athlete_id", akt.athlete_id)
      .eq("day", akt.day);
    const kandydaci = ((data ?? []) as PlanRow[]).filter((p) => !p.external_id && tenSport(p.sport));
    if (kandydaci.length === 1) plan = kandydaci[0];
  }

  const kroki = plan ? krokiPlanu(plan.workout_doc, liczba(akt.ftp), liczba(akt.lthr)) : [];
  const wynik = kroki.length ? analizujTrening(kroki, przebiegi, interwaly) : null;

  await admin
    .from("activities")
    .update({
      ...uzupelnienia,
      intervals: interwaly,
      plan_id: plan?.id || null,
      app_plan_id: appPlanId,
      realization_pct: wynik?.realizacja_pct ?? null,
      intervals_ok_pct: wynik?.interwaly_pct ?? null,
      interval_results: wynik?.interwaly.length ? wynik.interwaly : null,
      analyzed_at: new Date().toISOString(),
    })
    .eq("id", activityId);

  if (Object.keys(przebiegi).length) {
    await admin
      .from("activity_streams")
      .upsert({ activity_id: activityId, athlete_id: akt.athlete_id, step_secs: 5, streams: probkuj(przebiegi, 5) });
  }
  return true;
}

export async function synchronizujZawodnika(
  admin: SupabaseClient,
  klient: IntervalsClient,
  zawodnik: { athlete_id: string; intervals_athlete_id: string },
  dni: number
): Promise<{ aktywnosci: number; przeanalizowane: number; alerty: number }> {
  const { athlete_id: id, intervals_athlete_id: iid } = zawodnik;
  const z = await zgody(admin, id);
  if (!z.zdrowie) {
    await admin
      .from("athlete_profiles")
      .update({ sync_error: "Brak zgody zawodnika na przetwarzanie danych zdrowotnych – dane nie są pobierane." })
      .eq("athlete_id", id);
    return { aktywnosci: 0, przeanalizowane: 0, alerty: 0 };
  }

  const dzis = dzisiaj();
  const od = dodajDni(dzis, -dni);

  // 1. Plan (od okna wstecz do 2 tygodni naprzód)
  const planDo = dodajDni(dzis, 14);
  const plan = (await klient.plan(iid, od, planDo)).map((e) => mapujPlan(e, id)).filter((x) => x !== null);
  if (plan.length) await admin.from("planned_workouts").upsert(plan);
  for (const p of plan) {
    if (p.external_id?.startsWith("pos-")) {
      await admin.from("plan_items").update({ intervals_event_id: p.id }).eq("id", p.external_id.slice(4)).is("intervals_event_id", null);
    }
  }
  const idsPlanu = plan.map((p) => p.id);
  let usun = admin.from("planned_workouts").delete().eq("athlete_id", id).gte("day", od).lte("day", planDo);
  if (idsPlanu.length) usun = usun.not("id", "in", `(${idsPlanu.join(",")})`);
  await usun;

  // 2. Treningi
  const akt = (await klient.aktywnosci(iid, od, dzis)).map((a) => mapujAktywnosc(a, id)).filter((x) => x !== null);
  if (akt.length) await admin.from("activities").upsert(akt.map((a) => ({ ...a, synced_at: new Date().toISOString() })));

  // 3. Analiza nowych treningów (ostatnie 14 dni)
  const { data: doAnalizy } = await admin
    .from("activities")
    .select("id")
    .eq("athlete_id", id)
    .is("analyzed_at", null)
    .gte("day", dodajDni(dzis, -DNI_ANALIZY))
    .order("day", { ascending: false })
    .limit(20);
  let przeanalizowane = 0;
  for (const a of doAnalizy ?? []) if (await analizujAktywnosc(admin, klient, a.id as string)) przeanalizowane++;

  // 4. Wellness (min. 35 dni – potrzebne do norm z 28 dni)
  const wOd = dodajDni(dzis, -Math.max(dni, 35));
  const well = (await klient.wellness(iid, wOd, dzis)).map((w) => mapujWellness(w, id, z.cykl)).filter((x) => x !== null);
  if (well.length) await admin.from("wellness").upsert(well.map((w) => ({ ...w, synced_at: new Date().toISOString() })));

  // 5. Alerty
  const alerty = await sprawdzAlerty(admin, id);

  await admin.from("athlete_profiles").update({ last_sync_at: new Date().toISOString(), sync_error: null }).eq("athlete_id", id);
  return { aktywnosci: akt.length, przeanalizowane, alerty };
}

/**
 * Automatyczne powiązanie: zawodnik w aplikacji bez konta intervals.icu, którego e-mail
 * jest identyczny z e-mailem dokładnie jednego konta z listy trenera – łączymy bez pytania.
 * Dopasowania po imieniu i nazwisku zatwierdza trener ręcznie (Ustawienia › intervals.icu).
 */
export async function polaczAutomatycznie(admin: SupabaseClient, klient: IntervalsClient): Promise<number> {
  const { data: niepolaczeni } = await admin
    .from("athlete_profiles")
    .select("athlete_id, profiles!inner(email, is_active)")
    .is("intervals_athlete_id", null)
    .eq("profiles.is_active", true);
  if (!niepolaczeni?.length) return 0;

  const { data: polaczeni } = await admin.from("athlete_profiles").select("intervals_athlete_id").not("intervals_athlete_id", "is", null);
  const zajete = new Set((polaczeni ?? []).map((p) => p.intervals_athlete_id as string));

  const kandydaci = (await klient.zawodnicy()).filter((z) => !zajete.has(z.id));
  const poEmailu = new Map<string, { id: string; name: string }[]>();
  for (const z of kandydaci) {
    try {
      const p = await klient.profil(z.id);
      const email = typeof p.email === "string" ? p.email.trim().toLowerCase() : "";
      if (email) poEmailu.set(email, [...(poEmailu.get(email) ?? []), z]);
    } catch {
      // brak dostępu do profilu – zostaje ręczne powiązanie
    }
  }

  let ile = 0;
  for (const n of niepolaczeni) {
    const prof = (Array.isArray(n.profiles) ? n.profiles[0] : n.profiles) as { email: string } | null;
    const traf = prof ? poEmailu.get(prof.email.toLowerCase()) : undefined;
    if (traf?.length !== 1) continue; // brak albo niejednoznaczne – decyduje trener
    const { error } = await admin
      .from("athlete_profiles")
      .update({ intervals_athlete_id: traf[0].id, intervals_name: traf[0].name, intervals_linked_at: new Date().toISOString() })
      .eq("athlete_id", n.athlete_id)
      .is("intervals_athlete_id", null);
    if (!error) ile++;
  }
  return ile;
}

/** Synchronizacja wszystkich (lub jednego) powiązanych zawodników. */
export async function synchronizuj(opcje: { wyzwalacz: "manual" | "cron" | "webhook"; dni?: number; athleteId?: string; intervalsId?: string }): Promise<WynikSynchronizacji> {
  const admin = createAdminClient();
  const klient = klientIntervals();
  const { data: log } = await admin.from("sync_log").insert({ trigger: opcje.wyzwalacz }).select("id").single();

  let polaczeni = 0;
  const bledyPolaczenia: string[] = [];
  if (!opcje.athleteId && !opcje.intervalsId) {
    try {
      polaczeni = await polaczAutomatycznie(admin, klient);
    } catch (e) {
      bledyPolaczenia.push(`automatyczne łączenie: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  let q = admin
    .from("athlete_profiles")
    .select("athlete_id, intervals_athlete_id, last_sync_at, profiles!inner(is_active)")
    .not("intervals_athlete_id", "is", null)
    .eq("profiles.is_active", true);
  if (opcje.athleteId) q = q.eq("athlete_id", opcje.athleteId);
  if (opcje.intervalsId) q = q.eq("intervals_athlete_id", opcje.intervalsId);
  const { data: zawodnicy } = await q;

  const wynik: WynikSynchronizacji = { polaczeni, zawodnicy: 0, aktywnosci: 0, przeanalizowane: 0, alerty: 0, zapytania: 0, bledy: bledyPolaczenia };
  for (const z of zawodnicy ?? []) {
    // pierwsze pobranie: 8 tygodni wstecz
    const dni = opcje.dni ?? (z.last_sync_at ? 3 : 56);
    try {
      const r = await synchronizujZawodnika(admin, klient, z as { athlete_id: string; intervals_athlete_id: string }, dni);
      wynik.zawodnicy++;
      wynik.aktywnosci += r.aktywnosci;
      wynik.przeanalizowane += r.przeanalizowane;
      wynik.alerty += r.alerty;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      wynik.bledy.push(msg);
      await admin.from("athlete_profiles").update({ sync_error: msg.slice(0, 300) }).eq("athlete_id", z.athlete_id);
    }
  }
  if (!opcje.athleteId && !opcje.intervalsId) {
    try {
      wynik.alerty += await alertyNotatek(admin);
    } catch {}
  }
  wynik.zapytania = klient.zapytania;

  if (log) {
    await admin
      .from("sync_log")
      .update({
        finished_at: new Date().toISOString(),
        athletes: wynik.zawodnicy,
        activities: wynik.aktywnosci,
        requests: wynik.zapytania,
        error: wynik.bledy.length ? wynik.bledy.join(" | ").slice(0, 1000) : null,
      })
      .eq("id", log.id);
  }
  return wynik;
}
