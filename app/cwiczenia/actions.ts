"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { MAKS_FILM, pelnaNazwa, poprawneId, sciezkaFilmu, sprawdzCwiczenie, TYPY_FILMU, type DaneCwiczenia } from "@/lib/silownia/cwiczenia";

type Wynik = { ok?: string; blad?: string };
const BRAK = { blad: "Brak uprawnień." };

function odswiez() {
  revalidatePath("/trener/silownia");
  revalidatePath("/motoryczny/silownia");
}

const opis = (e: { code?: string }): string =>
  e.code === "23505"
    ? "Ćwiczenie o tej angielskiej nazwie już jest w bibliotece. Sprawdź też archiwum."
    : e.code === "23503"
      ? "Tego ćwiczenia nie da się usunąć, bo jest w programie albo w historii treningów. Przenieś je do archiwum."
      : "Nie udało się zapisać. Spróbuj ponownie.";

export async function zapiszCwiczenie(d: DaneCwiczenia): Promise<Wynik & { id?: string }> {
  const ja = await getCurrentProfile();
  if (!ja || ja.role === "athlete") return BRAK;
  const { wiersz, blad } = sprawdzCwiczenie(d);
  if (!wiersz) return { blad };
  const supabase = await createClient();
  let id = d.id;
  if (d.id) {
    if (!poprawneId(d.id)) return BRAK;
    const { data, error } = await supabase.from("exercises").update(wiersz).eq("id", d.id).select("id");
    if (error) return { blad: opis(error) };
    if (!data?.length) return { blad: "Tego ćwiczenia już nie ma w bibliotece." };
  } else {
    const { data, error } = await supabase.from("exercises").insert({ ...wiersz, created_by: ja.id }).select("id").single();
    if (error || !data) return { blad: opis(error ?? {}) };
    id = data.id as string;
  }
  odswiez();
  return { id: id ?? undefined, ok: d.id ? `Zapisano: ${pelnaNazwa(wiersz)}.` : `Dodano: ${pelnaNazwa(wiersz)}.` };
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
  const { data, error } = await (await createClient()).from("exercises").delete().eq("id", id).select("name, name_pl, animation_path");
  if (error) return { blad: opis(error) };
  if (!data?.length) return { blad: "Tego ćwiczenia już nie ma w bibliotece." };
  if (data[0].animation_path) await usunPlik(data[0].animation_path as string);
  odswiez();
  return { ok: `Usunięto: ${pelnaNazwa(data[0])}.` };
}

// ---------- Film 3D ----------
const magazyn = () => createAdminClient().storage.from("cwiczenia");
async function usunPlik(sciezka: string) {
  await magazyn().remove([sciezka]);
}

/** Jednorazowy link do wgrania filmu wprost z przeglądarki do prywatnego magazynu. */
export async function linkDoFilmu(id: string, typ: string, rozmiar: number): Promise<{ path?: string; token?: string; blad?: string }> {
  const ja = await getCurrentProfile();
  if (!ja || ja.role === "athlete" || !poprawneId(id)) return BRAK;
  const koncowka = TYPY_FILMU[typ];
  if (!koncowka) return { blad: "Wybierz film w formacie MP4 lub WebM." };
  if (!(rozmiar > 0 && rozmiar <= MAKS_FILM)) return { blad: "Film jest za duży (maks. 30 MB)." };
  const { data: jest } = await (await createClient()).from("exercises").select("id").eq("id", id).maybeSingle();
  if (!jest) return { blad: "Tego ćwiczenia już nie ma w bibliotece." };
  const { data, error } = await magazyn().createSignedUploadUrl(`${id}/${crypto.randomUUID()}.${koncowka}`);
  return error || !data ? { blad: "Nie udało się przygotować wysyłki filmu." } : { path: data.path, token: data.token };
}

/** Podpina wgrany film (albo odpina, gdy brak ścieżki) i usuwa poprzedni plik. */
export async function ustawFilm(id: string, sciezka: string | null): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja || ja.role === "athlete" || !poprawneId(id) || (sciezka !== null && !sciezkaFilmu(id, sciezka))) return BRAK;
  const supabase = await createClient();
  const { data: byl } = await supabase.from("exercises").select("animation_path").eq("id", id).maybeSingle();
  if (!byl) return { blad: "Tego ćwiczenia już nie ma w bibliotece." };
  const { data, error } = await supabase.from("exercises").update(sciezka ? { animation_path: sciezka } : { animation_path: null, animation_credit: null }).eq("id", id).select("id");
  if (error || !data?.length) {
    if (sciezka) await usunPlik(sciezka);
    return { blad: "Nie udało się zapisać filmu." };
  }
  if (byl.animation_path && byl.animation_path !== sciezka) await usunPlik(byl.animation_path as string);
  odswiez();
  return { ok: sciezka ? "Dodano film." : "Usunięto film." };
}
