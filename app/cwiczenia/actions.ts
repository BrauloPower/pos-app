"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pelnaNazwa, poprawneId, sprawdzCwiczenie, type DaneCwiczenia } from "@/lib/silownia/cwiczenia";

type Wynik = { ok?: string; blad?: string };
const BRAK = { blad: "Brak uprawnień." };

function odswiez() {
  revalidatePath("/trener/cwiczenia");
  revalidatePath("/motoryczny/cwiczenia");
}

const opis = (e: { code?: string }): string =>
  e.code === "23505"
    ? "Ćwiczenie o tej angielskiej nazwie już jest w bibliotece. Sprawdź też archiwum."
    : e.code === "23503"
      ? "Tego ćwiczenia nie da się usunąć, bo jest w programie albo w historii treningów. Przenieś je do archiwum."
      : "Nie udało się zapisać. Spróbuj ponownie.";

export async function zapiszCwiczenie(d: DaneCwiczenia): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja || ja.role === "athlete") return BRAK;
  const { wiersz, blad } = sprawdzCwiczenie(d);
  if (!wiersz) return { blad };
  const supabase = await createClient();
  if (d.id) {
    if (!poprawneId(d.id)) return BRAK;
    const { data, error } = await supabase.from("exercises").update(wiersz).eq("id", d.id).select("id");
    if (error) return { blad: opis(error) };
    if (!data?.length) return { blad: "Tego ćwiczenia już nie ma w bibliotece." };
  } else {
    const { error } = await supabase.from("exercises").insert({ ...wiersz, created_by: ja.id });
    if (error) return { blad: opis(error) };
  }
  odswiez();
  return { ok: d.id ? `Zapisano: ${pelnaNazwa(wiersz)}.` : `Dodano: ${pelnaNazwa(wiersz)}.` };
}

export async function archiwizujCwiczenie(id: string, doArchiwum: boolean): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja || ja.role === "athlete" || !poprawneId(id)) return BRAK;
  const { data, error } = await (await createClient())
    .from("exercises")
    .update({ archived_at: doArchiwum ? new Date().toISOString() : null })
    .eq("id", id)
    .select("name, name_pl");
  if (error) return { blad: opis(error) };
  if (!data?.length) return { blad: "Tego ćwiczenia już nie ma w bibliotece." };
  odswiez();
  return { ok: doArchiwum ? `Przeniesiono do archiwum: ${pelnaNazwa(data[0])}.` : `Przywrócono: ${pelnaNazwa(data[0])}.` };
}

export async function usunCwiczenie(id: string): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (ja?.role !== "head_coach" || !poprawneId(id)) return BRAK;
  const { data, error } = await (await createClient()).from("exercises").delete().eq("id", id).select("name, name_pl");
  if (error) return { blad: opis(error) };
  if (!data?.length) return { blad: "Tego ćwiczenia już nie ma w bibliotece." };
  odswiez();
  return { ok: `Usunięto: ${pelnaNazwa(data[0])}.` };
}
