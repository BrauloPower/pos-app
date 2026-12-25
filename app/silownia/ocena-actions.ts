"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getCurrentProfile, requireRole } from "@/lib/auth";
import { imieNazwisko } from "@/lib/format";
import { powiadom } from "@/lib/push";
import { poprawneId } from "@/lib/silownia/cwiczenia";
import { czytajOceneSesji, MAKS_UWAGA, type RozmowaTreningu } from "@/lib/silownia/ocena";
import { adresaciUwagi, wczytajRozmoweTrenera } from "@/lib/silownia/ocena-serwer";
import { adresTreningu } from "@/lib/silownia/trening";
import { createClient } from "@/lib/supabase/server";
import type { Profil } from "@/lib/types";

type Wynik = { ok?: string; blad?: string };
const BRAK_ZGODY = "Ocena wymaga aktualnej zgody na dane o zdrowiu. Potwierdzisz ją na ekranie startowym albo w zakładce Konto.";

/** Powiadomienie dla drugiej strony. Bez treści uwagi, bo widać je na zablokowanym ekranie. */
async function powiadomDruga(ja: Pick<Profil, "id" | "role" | "first_name" | "last_name" | "email">, wpis: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("workout_logs").select("athlete_id, program_session_id, week_no, program_sessions(label, programs(name))").eq("id", wpis).maybeSingle();
  if (!data) return;
  const s = data.program_sessions as unknown as { label: string; programs: { name: string } | null } | null;
  const body = `${[s?.programs?.name, s?.label].filter(Boolean).join(" · ")}, tydzień ${data.week_no}`;
  const zawodnik = data.athlete_id as string;
  after(async () => {
    if (ja.role !== "athlete") return powiadom([zawodnik], "komunikaty", { title: "Trener odpowiedział pod treningiem", body, url: adresTreningu(data.program_session_id as string, data.week_no as number), tag: `silownia-${wpis}` });
    const { ids, url } = await adresaciUwagi(zawodnik);
    await powiadom(ids, "alerty", { title: `Uwaga do treningu: ${imieNazwisko(ja)}`, body, url, tag: `silownia-${wpis}` });
  });
}

/** Zawodnik ocenia trening siłowy. Ponowny zapis poprawia poprzednią ocenę. */
export async function zapiszOceneSesji(d: { wpis: string; samopoczucie: number | null; rpe: number | null; uwaga: string }): Promise<Wynik> {
  const ja = await requireRole("athlete");
  if (!poprawneId(d.wpis)) return { blad: "Nie znaleziono tego treningu." };
  const ocena = czytajOceneSesji(d);
  if ("blad" in ocena) return ocena;
  const supabase = await createClient();
  const { data: przed } = await supabase.from("workout_logs").select("athlete_note").eq("id", d.wpis).maybeSingle();
  // RLS sprawdza, czy to trening tego zawodnika, czy wpis jest jeszcze otwarty i czy jest zgoda
  const { data, error } = await supabase.from("workout_logs").update(ocena).eq("id", d.wpis).eq("athlete_id", ja.id).select("id");
  if (error) return { blad: error.code === "42501" ? BRAK_ZGODY : "Nie udało się zapisać oceny. Spróbuj ponownie." };
  if (!data?.length) return { blad: "Czas na ocenę tego treningu minął. Możesz jeszcze napisać do trenera poniżej." };
  if (ocena.athlete_note && ocena.athlete_note !== przed?.athlete_note) await powiadomDruga(ja, d.wpis);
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
  await Promise.all([oznaczPrzeczytane(wpis), powiadomDruga(ja, wpis)]);
  revalidatePath(ja.role === "athlete" ? "/zawodnik" : ja.role === "sc_coach" ? "/motoryczny" : "/trener", "layout");
  return { ok: "Wysłano." };
}

/** Cała rozmowa pod treningiem dla okna w kalendarzu trenera. */
export async function wczytajRozmowe(wpis: string): Promise<RozmowaTreningu | { blad: string }> {
  await requireRole("head_coach", "sc_coach");
  const r = poprawneId(wpis) ? await wczytajRozmoweTrenera(await createClient(), wpis) : null;
  return r ?? { blad: "Nie znaleziono tego treningu. Odśwież stronę." };
}

/** Zapamiętuje, że ta osoba widziała rozmowę pod treningiem. */
export async function oznaczPrzeczytane(wpis: string): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja || !poprawneId(wpis)) return { blad: "Zaloguj się ponownie." };
  const supabase = await createClient();
  const { error } = await supabase.from("log_reads").upsert({ workout_log_id: wpis, user_id: ja.id, read_at: new Date().toISOString() });
  return error ? { blad: "Nie udało się zapisać. Spróbuj ponownie." } : { ok: "Przeczytane." };
}
