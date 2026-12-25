"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile, requireRole } from "@/lib/auth";
import { poprawneId } from "@/lib/silownia/cwiczenia";
import { czytajOceneSesji, MAKS_UWAGA } from "@/lib/silownia/ocena";
import { createClient } from "@/lib/supabase/server";

type Wynik = { ok?: string; blad?: string };
const BRAK_ZGODY = "Ocena wymaga aktualnej zgody na dane o zdrowiu. Potwierdzisz ją na ekranie startowym albo w zakładce Konto.";

/** Zawodnik ocenia trening siłowy. Ponowny zapis poprawia poprzednią ocenę. */
export async function zapiszOceneSesji(d: { wpis: string; samopoczucie: number | null; rpe: number | null; uwaga: string }): Promise<Wynik> {
  const ja = await requireRole("athlete");
  if (!poprawneId(d.wpis)) return { blad: "Nie znaleziono tego treningu." };
  const ocena = czytajOceneSesji(d);
  if ("blad" in ocena) return ocena;
  const supabase = await createClient();
  // RLS sprawdza, czy to trening tego zawodnika, czy wpis jest jeszcze otwarty i czy jest zgoda
  const { data, error } = await supabase.from("workout_logs").update(ocena).eq("id", d.wpis).eq("athlete_id", ja.id).select("id");
  if (error) return { blad: error.code === "42501" ? BRAK_ZGODY : "Nie udało się zapisać oceny. Spróbuj ponownie." };
  if (!data?.length) return { blad: "Czas na ocenę tego treningu minął. Możesz jeszcze napisać do trenera poniżej." };
  revalidatePath("/zawodnik", "layout");
  return { ok: "Zapisano." };
}

/** Wypowiedź pod treningiem: zawodnika albo trenera. */
export async function odpiszPodTreningiem(wpis: string, tresc: string): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja) return { blad: "Zaloguj się ponownie." };
  const body = String(tresc ?? "").trim().slice(0, MAKS_UWAGA);
  if (!poprawneId(wpis)) return { blad: "Nie znaleziono tego treningu." };
  if (!body) return { blad: "Napisz odpowiedź." };
  const supabase = await createClient();
  const { error } = await supabase.from("log_comments").insert({ workout_log_id: wpis, author_id: ja.id, body });
  if (error) return { blad: error.code === "42501" && ja.role === "athlete" ? BRAK_ZGODY : "Nie udało się wysłać. Spróbuj ponownie." };
  await oznaczPrzeczytane(wpis);
  revalidatePath("/zawodnik", "layout");
  return { ok: "Wysłano." };
}

/** Zapamiętuje, że ta osoba widziała rozmowę pod treningiem. */
export async function oznaczPrzeczytane(wpis: string): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja || !poprawneId(wpis)) return { blad: "Zaloguj się ponownie." };
  const supabase = await createClient();
  const { error } = await supabase.from("log_reads").upsert({ workout_log_id: wpis, user_id: ja.id, read_at: new Date().toISOString() });
  return error ? { blad: "Nie udało się zapisać. Spróbuj ponownie." } : { ok: "Przeczytane." };
}
