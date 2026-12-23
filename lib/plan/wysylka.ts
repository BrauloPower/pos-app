import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { dodajDni, poniedzialek } from "@/lib/daty";
import { parsujCwiczenia, tekstCwiczen } from "@/lib/plan/cwiczenia";
import { parsujKroki, reczneZBazy, skrot, tekstIntervals } from "@/lib/plan/kroki";
import { BladIntervals, intervalsSkonfigurowane, klientIntervals, usunWydarzenie, wyslijPlan } from "@/lib/intervals/client";
import type { WydarzenieDoWysylki } from "@/lib/intervals/client";

// Wysyłka planu do intervals.icu – wspólna dla trenera głównego i motorycznego.
// `supabase` to klient zalogowanej osoby: RLS decyduje, które treningi w ogóle zobaczy.

async function idIntervals(athleteId: string): Promise<string | null> {
  const { data } = await createAdminClient().from("athlete_profiles").select("intervals_athlete_id").eq("athlete_id", athleteId).maybeSingle();
  return (data?.intervals_athlete_id as string | null) ?? null;
}

/** Usuwa wysłany trening z kalendarza intervals.icu (błąd nie blokuje zmian w aplikacji). */
export async function usunZIntervals(athleteId: string, eventId: string | null): Promise<string | null> {
  if (!eventId || !intervalsSkonfigurowane()) return null;
  const iid = await idIntervals(athleteId);
  if (!iid) return null;
  try {
    await usunWydarzenie(klientIntervals(), iid, eventId);
    await createAdminClient().from("planned_workouts").delete().eq("id", eventId);
    return null;
  } catch (e) {
    if (e instanceof BladIntervals && e.status === 404) return null;
    return "Nie udało się usunąć treningu z intervals.icu – usuń go tam ręcznie.";
  }
}

/** Wysyła nowe i zmienione treningi z tygodnia (upsert po external_id). `ile` = 0, gdy wszystko jest już wysłane. */
export async function wyslijPlanTygodnia(supabase: SupabaseClient, athleteId: string, dzien: string): Promise<{ ile: number; pon: string } | { blad: string }> {
  if (!intervalsSkonfigurowane()) return { blad: "Brak klucza intervals.icu na serwerze." };
  const iid = await idIntervals(athleteId);
  if (!iid) return { blad: "Zawodnik nie jest połączony z intervals.icu (Ustawienia → intervals.icu)." };

  const pon = poniedzialek(dzien);
  const { data } = await supabase
    .from("plan_items")
    .select("id, day, sport, name, description, steps, exercises, duration_secs, tss_est, sent_hash")
    .eq("athlete_id", athleteId)
    .gte("day", pon)
    .lte("day", dodajDni(pon, 6));
  const doWysylki = (data ?? [])
    .map((p) => ({ p, hash: skrot(p as Parameters<typeof skrot>[0]) }))
    .filter(({ p, hash }) => p.sent_hash !== hash);
  if (!doWysylki.length) return { ile: 0, pon };

  const wydarzenia: WydarzenieDoWysylki[] = doWysylki.map(({ p }) => {
    const r = reczneZBazy(p.steps, p.duration_secs as number | null, p.tss_est as number | null);
    return {
      external_id: `pos-${p.id}`,
      category: "WORKOUT",
      start_date_local: `${p.day}T00:00:00`,
      type: p.sport as string,
      name: p.name as string,
      description: [
        ((p.description as string | null) ?? "").trim(),
        tekstCwiczen(parsujCwiczenia(p.exercises)),
        tekstIntervals(parsujKroki(p.steps), p.sport as string),
      ]
        .filter(Boolean)
        .join("\n\n"),
      ...(r?.sekundy != null ? { moving_time: r.sekundy } : {}),
      ...(r?.tss != null ? { icu_training_load: r.tss } : {}),
    };
  });

  let odp: Record<string, unknown>[] | null;
  try {
    odp = (await wyslijPlan(klientIntervals(), iid, wydarzenia)) as Record<string, unknown>[] | null;
  } catch (e) {
    return { blad: `intervals.icu odrzuciło wysyłkę${e instanceof Error ? `: ${e.message}` : ""}.` };
  }
  const idPoExternal = new Map((odp ?? []).map((w) => [String(w.external_id ?? ""), w.id !== undefined ? String(w.id) : null]));
  const teraz = new Date().toISOString();
  // Pola wysyłki zapisuje serwer – trener motoryczny nie ma do nich prawa zapisu
  const admin = createAdminClient();
  await Promise.all(
    doWysylki.map(({ p, hash }) =>
      admin
        .from("plan_items")
        .update({ sent_at: teraz, sent_hash: hash, intervals_event_id: idPoExternal.get(`pos-${p.id}`) ?? null })
        .eq("id", p.id)
    )
  );
  return { ile: doWysylki.length, pon };
}
