"use server";

import { otworzRozmowe, wyslijWiadomosc } from "@/app/czat/actions";
import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Szkic od asystenta wysłany przez zawodnika jako jego zwykła wiadomość na czacie. */
export async function wyslijDoTrenera(tresc: string): Promise<{ rozmowa?: string; blad?: string }> {
  await requireOnboarded("athlete");
  const body = String(tresc ?? "").trim();
  if (!body) return { blad: "Wiadomość jest pusta." };
  const { data } = await (await createClient()).from("profiles").select("id").eq("role", "head_coach").eq("is_active", true).order("created_at").limit(1);
  const trener = data?.[0]?.id as string | undefined;
  if (!trener) return { blad: "Nie znaleziono trenera." };
  const r = await otworzRozmowe(trener);
  if (!r.id) return { blad: r.blad ?? "Nie udało się otworzyć czatu." };
  const w = await wyslijWiadomosc({ conversationId: r.id, thread: null, body });
  return w.blad ? { blad: w.blad } : { rozmowa: r.id };
}
