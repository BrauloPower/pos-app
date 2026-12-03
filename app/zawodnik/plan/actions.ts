"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { after } from "next/server";
import { powiadom, trenerzyGlowni } from "@/lib/push";
import { imieNazwisko } from "@/lib/format";

type Wynik = { ok?: string; blad?: string };

/** Zawodnik dodaje lub poprawia swoje zawody; priorytet tylko proponuje (ustala trener). */
export async function zapiszZawodyZawodnik(d: {
  id?: string | null;
  name: string;
  day: string;
  sport?: string | null;
  distance?: string | null;
  proposed_priority?: string | null;
  goal?: string | null;
}): Promise<Wynik> {
  const ja = await requireRole("athlete");
  const name = String(d.name ?? "").trim().slice(0, 120);
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(d.day)) return { blad: "Podaj nazwę i datę zawodów." };
  const wiersz = {
    name,
    day: d.day,
    sport: d.sport || null,
    distance: (d.distance ?? "").trim().slice(0, 60) || null,
    proposed_priority: ["A", "B", "C"].includes(String(d.proposed_priority)) ? d.proposed_priority : null,
    goal: (d.goal ?? "").trim().slice(0, 300) || null,
    updated_at: new Date().toISOString(),
  };
  const supabase = await createClient();
  const { error } = d.id
    ? await supabase.from("races").update(wiersz).eq("id", d.id).eq("athlete_id", ja.id)
    : await supabase.from("races").insert({ ...wiersz, athlete_id: ja.id, created_by: ja.id });
  revalidatePath("/zawodnik/plan");
  if (!error && !d.id) {
    after(async () =>
      powiadom(await trenerzyGlowni(), "alerty", {
        title: "Nowe zawody zawodnika",
        body: `${imieNazwisko(ja)}: ${name} (${d.day.split("-").reverse().join(".")}) – ustal priorytet.`,
        url: `/trener/kalendarz?z=${ja.id}&w=${d.day}`,
      })
    );
  }
  return error ? { blad: "Nie udało się zapisać zawodów." } : { ok: "Zapisano. Trener dostał powiadomienie." };
}

export async function usunZawodyZawodnik(id: string): Promise<Wynik> {
  const ja = await requireRole("athlete");
  const supabase = await createClient();
  const { error } = await supabase.from("races").delete().eq("id", id).eq("athlete_id", ja.id);
  revalidatePath("/zawodnik/plan");
  return error ? { blad: "Nie udało się usunąć." } : { ok: "Usunięto." };
}
