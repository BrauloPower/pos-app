"use server";

import { revalidatePath } from "next/cache";
import { requireRole, imieNazwisko } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { klientIntervals, intervalsSkonfigurowane } from "@/lib/intervals/client";
import { synchronizuj, type WynikSynchronizacji } from "@/lib/intervals/sync";
import { ALERTY_SZCZEGOLOWE } from "@/lib/plan/motoryczny";
import type { Profil } from "@/lib/types";

export type ZawodnikIntervals = { id: string; name: string; email: string | null };
export type StanParowania = {
  blad?: string;
  trener?: string;
  zawodnicyIntervals?: ZawodnikIntervals[];
  propozycje?: Record<string, string>; // athlete_id (aplikacja) → id intervals
};

const normalizuj = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");

/** Wczytuje zawodników trenera z intervals.icu i proponuje dopasowanie (e-mail, potem imię i nazwisko). */
export async function wczytajZawodnikowIntervals(): Promise<StanParowania> {
  await requireRole("head_coach");
  if (!intervalsSkonfigurowane()) return { blad: "Brak klucza INTERVALS_API_KEY w .env.local." };

  try {
    const klient = klientIntervals();
    const ja = await klient.ja();
    const lista = await klient.zawodnicy();
    const zEmail: ZawodnikIntervals[] = [];
    for (const z of lista) {
      let email: string | null = null;
      try {
        const p = await klient.profil(z.id);
        email = typeof p.email === "string" ? p.email.toLowerCase() : null;
      } catch {
        // brak dostępu do profilu – zostaje dopasowanie po nazwisku
      }
      zEmail.push({ ...z, email });
    }

    const admin = createAdminClient();
    const { data } = await admin.from("profiles").select("id, first_name, last_name, email").eq("role", "athlete");
    const propozycje: Record<string, string> = {};
    for (const p of (data ?? []) as Pick<Profil, "id" | "first_name" | "last_name" | "email">[]) {
      const poEmail = zEmail.find((z) => z.email && z.email === p.email.toLowerCase());
      const poNazwie = zEmail.find((z) => normalizuj(z.name) === normalizuj(imieNazwisko(p)));
      const traf = poEmail ?? poNazwie;
      if (traf) propozycje[p.id] = traf.id;
    }
    // ID trenera do instrukcji dla zawodników (Konto › intervals.icu)
    if (ja.id) {
      const { data: ust } = await admin.from("app_settings").select("company").eq("id", 1).single();
      const firma = (ust?.company ?? {}) as Record<string, unknown>;
      if (firma.intervals_coach_id !== String(ja.id)) {
        await admin.from("app_settings").update({ company: { ...firma, intervals_coach_id: String(ja.id) } }).eq("id", 1);
      }
    }
    return { trener: String(ja.name ?? ja.id ?? ""), zawodnicyIntervals: zEmail, propozycje };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      blad: msg.includes("401") || msg.includes("403") ? "intervals.icu odrzuca klucz API – sprawdź INTERVALS_API_KEY." : `Błąd intervals.icu: ${msg}`,
    };
  }
}

/** Zapisuje powiązania zawodnik ↔ intervals.icu. */
export async function zapiszPowiazania(fd: FormData): Promise<void> {
  await requireRole("head_coach");
  const admin = createAdminClient();
  const nazwy = JSON.parse(String(fd.get("nazwy") ?? "{}")) as Record<string, string>;
  for (const [klucz, wartosc] of fd.entries()) {
    if (!klucz.startsWith("iid:")) continue;
    const athleteId = klucz.slice(4);
    const iid = String(wartosc).trim();
    await admin
      .from("athlete_profiles")
      .update(
        iid
          ? { intervals_athlete_id: iid, intervals_name: nazwy[iid] ?? null, intervals_linked_at: new Date().toISOString() }
          : { intervals_athlete_id: null, intervals_name: null, intervals_linked_at: null, last_sync_at: null }
      )
      .eq("athlete_id", athleteId);
  }
  revalidatePath("/trener/ustawienia");
  revalidatePath("/trener/zawodnicy");
}

export type StanSynchronizacji = { blad?: string; wynik?: WynikSynchronizacji };

export async function synchronizujTeraz(_: StanSynchronizacji): Promise<StanSynchronizacji> {
  await requireRole("head_coach");
  if (!intervalsSkonfigurowane()) return { blad: "Brak klucza INTERVALS_API_KEY w .env.local." };
  try {
    const wynik = await synchronizuj({ wyzwalacz: "manual" });
    revalidatePath("/", "layout");
    return { wynik };
  } catch (e) {
    return { blad: e instanceof Error ? e.message : String(e) };
  }
}

/** Progi alertów. */
export async function zapiszProgi(_: { blad?: string; ok?: string }, fd: FormData): Promise<{ blad?: string; ok?: string }> {
  const ja = await requireRole("head_coach");
  const admin = createAdminClient();
  const { data: reguly } = await admin.from("alert_rules").select("key");
  for (const r of reguly ?? []) {
    const k = r.key as string;
    const prog = Number(String(fd.get(`${k}.threshold`) ?? "").replace(",", "."));
    const { error } = await admin
      .from("alert_rules")
      .update({
        enabled: fd.get(`${k}.enabled`) === "on",
        for_sc: fd.get(`${k}.for_sc`) === "on" && !ALERTY_SZCZEGOLOWE.includes(k),
        threshold: Number.isFinite(prog) ? prog : null,
        updated_by: ja.id,
        updated_at: new Date().toISOString(),
      })
      .eq("key", k);
    if (error) return { blad: "Nie udało się zapisać progów." };
  }
  revalidatePath("/", "layout");
  return { ok: "Zapisano progi alertów. Nowe progi działają od następnej synchronizacji." };
}

/** Widoczność wskaźników w raportach. */
export async function zapiszWskazniki(_: { blad?: string; ok?: string }, fd: FormData): Promise<{ blad?: string; ok?: string }> {
  await requireRole("head_coach");
  const admin = createAdminClient();
  const { data: wsk } = await admin.from("metrics").select("key");
  for (const m of wsk ?? []) {
    const k = m.key as string;
    const { error } = await admin
      .from("metrics")
      .update({
        show_coach: fd.get(`${k}.coach`) === "on",
        show_athlete: fd.get(`${k}.athlete`) === "on",
        show_dashboard: fd.get(`${k}.dashboard`) === "on",
      })
      .eq("key", k);
    if (error) return { blad: "Nie udało się zapisać." };
  }
  revalidatePath("/", "layout");
  return { ok: "Zapisano widoczność wskaźników." };
}

/** Zamknięcie alertu przez trenera. */
export async function zamknijAlert(fd: FormData): Promise<void> {
  const ja = await requireRole("head_coach");
  const admin = createAdminClient();
  await admin
    .from("alerts")
    .update({ resolved_at: new Date().toISOString(), resolved_by: ja.id })
    .eq("id", Number(fd.get("id")));
  revalidatePath("/trener");
}
