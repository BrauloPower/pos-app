"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { czytajOcene } from "@/lib/ocena";
import { createClient } from "@/lib/supabase/server";

/** Zawodnik ocenia swój trening; ponowny zapis poprawia poprzednią ocenę. */
export async function zapiszOcene(d: { activityId: string; feel: number | null; fatigue: number | null; comment: string }): Promise<{ ok?: string; blad?: string }> {
  const ja = await requireRole("athlete");
  const ocena = czytajOcene(d);
  if ("blad" in ocena) return ocena;
  const supabase = await createClient();
  // RLS sprawdza, czy to trening tego zawodnika i czy jest zgoda na dane o zdrowiu
  const { error } = await supabase.from("activity_feedback").upsert({ activity_id: String(d.activityId), athlete_id: ja.id, ...ocena });
  if (error) return { blad: "Nie udało się zapisać. Sprawdź w zakładce Konto, czy zgoda na dane o zdrowiu jest udzielona." };
  revalidatePath("/zawodnik", "layout");
  return { ok: "Zapisano. Trener widzi Twoją ocenę." };
}
