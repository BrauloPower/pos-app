"use server";

import { revalidatePath } from "next/cache";
import { czytajLiczbe } from "@/lib/silownia/programy";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MODULY } from "@/lib/moduly";
import type { DaneFirmy } from "@/lib/types";

export type StanUstawien = { blad?: string; ok?: string };

const POLA_FIRMY: Exclude<keyof DaneFirmy, "weekly_note_tags" | "file_categories" | "platnosci" | "silownia">[] = [
  "name",
  "short_name",
  "app_description",
  "legal_name",
  "nip",
  "address",
  "email",
  "phone",
  "bank_account",
  "terms_url",
  "privacy_url",
];

async function aktualnaFirma(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.from("app_settings").select("company").eq("id", 1).single();
  return (data?.company ?? {}) as Partial<DaneFirmy>;
}

function odswiez() {
  revalidatePath("/", "layout");
}

export async function zapiszFirme(_: StanUstawien, fd: FormData): Promise<StanUstawien> {
  const trener = await requireRole("head_coach");
  const supabase = await createClient();
  const firma = await aktualnaFirma(supabase);

  for (const pole of POLA_FIRMY) firma[pole] = String(fd.get(pole) ?? "").trim().slice(0, 500);
  if (!firma.name) return { blad: "Nazwa firmy jest wymagana." };
  for (const pole of ["terms_url", "privacy_url"] as const) {
    if (firma[pole] && !/^https:\/\//.test(firma[pole]!)) return { blad: "Linki do dokumentów muszą zaczynać się od https://" };
  }

  const { error } = await supabase.from("app_settings").update({ company: firma, updated_by: trener.id }).eq("id", 1);
  if (error) return { blad: "Nie udało się zapisać." };
  odswiez();
  return { ok: "Zapisano dane firmy." };
}

export async function wgrajLogo(_: StanUstawien, fd: FormData): Promise<StanUstawien> {
  const trener = await requireRole("head_coach");
  const plik = fd.get("logo");
  if (!(plik instanceof File) || plik.size === 0) return { blad: "Wybierz plik z logo." };
  if (plik.size > 2 * 1024 * 1024) return { blad: "Logo może mieć maksymalnie 2 MB." };
  const rozszerzenie = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[plik.type];
  if (!rozszerzenie) return { blad: "Dozwolone formaty: PNG, JPG, WEBP." };

  const supabase = await createClient();
  const sciezka = `logo-${Date.now()}.${rozszerzenie}`;
  const { error: bladWgrania } = await supabase.storage
    .from("branding")
    .upload(sciezka, plik, { contentType: plik.type, upsert: false });
  if (bladWgrania) return { blad: "Nie udało się wgrać pliku." };

  const { data } = supabase.storage.from("branding").getPublicUrl(sciezka);
  const firma = await aktualnaFirma(supabase);
  firma.logo_url = data.publicUrl;
  const { error } = await supabase.from("app_settings").update({ company: firma, updated_by: trener.id }).eq("id", 1);
  if (error) return { blad: "Nie udało się zapisać logo." };
  odswiez();
  return { ok: "Logo zmienione." };
}

export async function zapiszModuly(_: StanUstawien, fd: FormData): Promise<StanUstawien> {
  const trener = await requireRole("head_coach");
  const moduly = Object.fromEntries(
    MODULY.map((m) => [m.klucz, { trener: fd.get(`${m.klucz}.trener`) === "on", zawodnik: fd.get(`${m.klucz}.zawodnik`) === "on" }])
  );
  const supabase = await createClient();
  const { error } = await supabase.from("app_settings").update({ modules: moduly, updated_by: trener.id }).eq("id", 1);
  if (error) return { blad: "Nie udało się zapisać." };
  odswiez();
  return { ok: "Zapisano widoczność modułów." };
}

export async function zapiszMojProfil(_: StanUstawien, fd: FormData): Promise<StanUstawien> {
  const ja = await requireRole("head_coach", "sc_coach", "athlete");
  const imie = String(fd.get("first_name") ?? "").trim().slice(0, 80);
  const nazwisko = String(fd.get("last_name") ?? "").trim().slice(0, 80);
  if (!imie || !nazwisko) return { blad: "Podaj imię i nazwisko." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ first_name: imie, last_name: nazwisko, phone: String(fd.get("phone") ?? "").trim().slice(0, 30) || null })
    .eq("id", ja.id);
  if (error) return { blad: "Nie udało się zapisać." };
  odswiez();
  return { ok: "Zapisano." };
}

/** Podpowiedzi „plany na kolejny tydzień” w notatce tygodniowej zawodnika (jedna w linii). */
export async function zapiszTagiNotatki(_: StanUstawien, fd: FormData): Promise<StanUstawien> {
  const trener = await requireRole("head_coach");
  const supabase = await createClient();
  const firma = await aktualnaFirma(supabase);
  firma.weekly_note_tags = Array.from(
    new Set(
      String(fd.get("tagi") ?? "")
        .split(/\n/)
        .map((t) => t.trim().slice(0, 40))
        .filter(Boolean)
    )
  ).slice(0, 20);
  const { error } = await supabase.from("app_settings").update({ company: firma, updated_by: trener.id }).eq("id", 1);
  if (error) return { blad: "Nie udało się zapisać." };
  odswiez();
  return { ok: "Zapisano." };
}

/** Zasady podpowiedzi ciężaru dla zawodnika. */
export async function zapiszZasadySilowni(_: StanUstawien, fd: FormData): Promise<StanUstawien> {
  const trener = await requireRole("head_coach");
  const pole = (nazwa: string, min: number, maks: number) => czytajLiczbe(String(fd.get(nazwa) ?? ""), min, maks);
  const [krok_gorna, krok_dolna, zapas] = [pole("krok_gorna", 0.25, 20), pole("krok_dolna", 0.25, 20), pole("zapas", 0, 10)];
  if (krok_gorna == null || krok_dolna == null) return { blad: "Wzrost ciężaru wpisz w kilogramach, od 0,25 do 20." };
  if (zapas == null || zapas % 1) return { blad: "Zapas wpisz jako liczbę powtórzeń od 0 do 10." };
  const supabase = await createClient();
  const firma = await aktualnaFirma(supabase);
  firma.silownia = { krok_gorna, krok_dolna, zapas };
  const { error } = await supabase.from("app_settings").update({ company: firma, updated_by: trener.id }).eq("id", 1);
  if (error) return { blad: "Nie udało się zapisać." };
  odswiez();
  return { ok: "Zapisano." };
}

/** Kategorie badań i plików zawodników (jedna w linii). */
export async function zapiszKategoriePlikow(_: StanUstawien, fd: FormData): Promise<StanUstawien> {
  const trener = await requireRole("head_coach");
  const supabase = await createClient();
  const firma = await aktualnaFirma(supabase);
  const lista = Array.from(
    new Set(
      String(fd.get("kategorie") ?? "")
        .split(/\n/)
        .map((t) => t.trim().slice(0, 60))
        .filter(Boolean)
    )
  ).slice(0, 30);
  firma.file_categories = lista.length ? lista : ["Inne"];
  const { error } = await supabase.from("app_settings").update({ company: firma, updated_by: trener.id }).eq("id", 1);
  if (error) return { blad: "Nie udało się zapisać." };
  odswiez();
  return { ok: "Zapisano." };
}
