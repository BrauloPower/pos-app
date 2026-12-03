"use server";

import { redirect } from "next/navigation";
import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { wymaganaNotatka } from "@/lib/plan/notatka";

export async function zapiszNotatke(_: { blad?: string }, fd: FormData): Promise<{ blad?: string }> {
  const ja = await requireOnboarded("athlete");
  const supabase = await createClient();
  const tydzien = await wymaganaNotatka(supabase, ja.id, ja.onboarded_at);
  if (!tydzien) redirect("/zawodnik");

  const samopoczucie = Number(fd.get("wellbeing"));
  if (!(samopoczucie >= 1 && samopoczucie <= 5)) return { blad: "Zaznacz samopoczucie (1–5)." };
  const realizacja = String(fd.get("realization_text") ?? "").trim().slice(0, 2000);
  if (!realizacja) return { blad: "Napisz krótko, jak poszła realizacja tygodnia." };

  const { error } = await supabase.from("weekly_notes").insert({
    athlete_id: ja.id,
    week_start: tydzien,
    wellbeing: samopoczucie,
    wellbeing_text: String(fd.get("wellbeing_text") ?? "").trim().slice(0, 2000) || null,
    realization_text: realizacja,
    next_week_tags: fd.getAll("next_week_tags").map((t) => String(t).slice(0, 40)).slice(0, 20),
    next_week_text: String(fd.get("next_week_text") ?? "").trim().slice(0, 2000) || null,
  });
  if (error) return { blad: "Nie udało się zapisać notatki. Spróbuj ponownie." };
  await supabase
    .from("alerts")
    .update({ resolved_at: new Date().toISOString() })
    .eq("dedupe_key", `note:${ja.id}:${tydzien}`);
  redirect("/zawodnik");
}
