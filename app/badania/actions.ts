"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Profil } from "@/lib/types";

type Wynik = { ok?: string; blad?: string };
const UUID = /^[0-9a-f-]{36}$/i;
const MAKS = 25 * 1024 * 1024;

async function mogeDodac(ja: Profil | null, athleteId: string): Promise<boolean> {
  if (!ja || !UUID.test(athleteId)) return false;
  if (ja.role === "head_coach") return true;
  if (ja.role !== "athlete" || ja.id !== athleteId) return false;
  const { data } = await (await createClient()).rpc("ma_zgode_zdrowie", { p_user: ja.id });
  return !!data;
}

function odswiez() {
  revalidatePath("/trener/badania");
  revalidatePath("/zawodnik/badania");
}

function oczyscMetryki(m: unknown): Record<string, string> {
  if (!m || typeof m !== "object") return {};
  return Object.fromEntries(
    Object.entries(m as Record<string, unknown>)
      .map(([k, v]) => [String(k).trim().slice(0, 40), String(v ?? "").trim().slice(0, 40)])
      .filter(([k, v]) => k && v)
      .slice(0, 30)
  );
}

export async function linkDoBadania(athleteId: string, nazwa: string, rozmiar: number): Promise<{ path?: string; token?: string; blad?: string }> {
  const ja = await getCurrentProfile();
  if (!(await mogeDodac(ja, athleteId))) return { blad: "Brak uprawnień (zawodnik potrzebuje zgody na dane o zdrowiu)." };
  if (rozmiar > MAKS) return { blad: "Plik jest za duży (maks. 25 MB)." };
  const bezpieczna = nazwa.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-80) || "plik";
  const { data, error } = await createAdminClient().storage.from("pliki").createSignedUploadUrl(`${athleteId}/${crypto.randomUUID()}-${bezpieczna}`);
  return error || !data ? { blad: "Nie udało się przygotować wysyłki." } : { path: data.path, token: data.token };
}

export async function zapiszBadanie(d: {
  athleteId: string;
  path: string;
  title: string;
  category: string;
  test_date: string | null;
  mime: string;
  size: number;
  metrics: Record<string, string>;
  note: string;
}): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja || !(await mogeDodac(ja, d.athleteId)) || !d.path.startsWith(`${d.athleteId}/`)) return { blad: "Brak uprawnień." };
  const title = d.title.trim().slice(0, 160);
  if (!title) return { blad: "Podaj nazwę badania." };
  const { error } = await (await createClient()).from("athlete_files").insert({
    athlete_id: d.athleteId,
    uploaded_by: ja.id,
    storage_path: d.path,
    title,
    category: d.category.slice(0, 60) || "Inne",
    test_date: d.test_date && /^\d{4}-\d{2}-\d{2}$/.test(d.test_date) ? d.test_date : null,
    mime: d.mime.slice(0, 80),
    size_bytes: Math.round(d.size),
    metrics: oczyscMetryki(d.metrics),
    note: d.note.trim().slice(0, 2000) || null,
  });
  odswiez();
  return error ? { blad: "Nie udało się zapisać badania." } : { ok: "Dodano badanie." };
}

export async function edytujBadanie(
  id: string,
  d: { title: string; category: string; test_date: string | null; metrics: Record<string, string>; note: string }
): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja) return { blad: "Zaloguj się ponownie." };
  const { error } = await (await createClient())
    .from("athlete_files")
    .update({
      title: d.title.trim().slice(0, 160) || "Badanie",
      category: d.category.slice(0, 60) || "Inne",
      test_date: d.test_date && /^\d{4}-\d{2}-\d{2}$/.test(d.test_date) ? d.test_date : null,
      metrics: oczyscMetryki(d.metrics),
      note: d.note.trim().slice(0, 2000) || null,
    })
    .eq("id", id);
  odswiez();
  return error ? { blad: "Nie udało się zapisać." } : { ok: "Zapisano." };
}

export async function usunBadanie(id: string): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja) return { blad: "Zaloguj się ponownie." };
  const supabase = await createClient();
  const { data } = await supabase.from("athlete_files").select("storage_path").eq("id", id).maybeSingle();
  const { data: usuniete, error } = await supabase.from("athlete_files").delete().eq("id", id).select("id");
  if (error || !usuniete?.length) return { blad: "Nie możesz usunąć tego pliku." };
  if (data?.storage_path) await createAdminClient().storage.from("pliki").remove([data.storage_path as string]);
  odswiez();
  return { ok: "Usunięto." };
}
