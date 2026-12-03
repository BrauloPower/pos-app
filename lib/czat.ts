import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { imieNazwisko } from "@/lib/format";
import type { Profil } from "@/lib/types";

// Czat: lista rozmów (osoby, z którymi wolno pisać + grupy), wiadomości, nieprzeczytane.

export interface Osoba {
  id: string;
  nazwa: string;
  rola: Profil["role"];
}

export interface WpisListy {
  klucz: string; // "o:<userId>" albo "g:<groupId>"
  rodzaj: "osoba" | "grupa";
  nazwa: string;
  podpis: string;
  conversationId: string | null;
  nieprzeczytane: number;
  ostatnia: string | null;
}

export interface Wiadomosc {
  id: number;
  conversation_id: string;
  sender_id: string;
  thread_athlete_id: string | null;
  body: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_mime: string | null;
  created_at: string;
}

export const KOLUMNY_WIADOMOSCI = "id, conversation_id, sender_id, thread_athlete_id, body, attachment_path, attachment_name, attachment_mime, created_at";

const ROLA_PODPIS: Record<Profil["role"], string> = { head_coach: "trener", sc_coach: "trener motoryczny", athlete: "zawodnik" };

/** Osoby, z którymi ja mogę pisać 1:1 (nazwiska trenerów pobiera serwer – zawodnik nie widzi cudzych profili). */
export async function kontakty(ja: Profil): Promise<Osoba[]> {
  const admin = createAdminClient();
  const { data: wszyscy } = await admin.from("profiles").select("id, role, first_name, last_name, email").eq("is_active", true).neq("id", ja.id);
  const lista = (wszyscy ?? []) as (Pick<Profil, "id" | "role" | "first_name" | "last_name" | "email">)[];
  let dozwoleni: typeof lista;
  if (ja.role === "head_coach") dozwoleni = lista;
  else {
    const { data: przyp } = await admin
      .from("sc_assignments")
      .select("sc_coach_id, athlete_id")
      .or(ja.role === "sc_coach" ? `sc_coach_id.eq.${ja.id}` : `athlete_id.eq.${ja.id}`);
    const powiazani = new Set((przyp ?? []).map((p) => (ja.role === "sc_coach" ? p.athlete_id : p.sc_coach_id) as string));
    dozwoleni = lista.filter((p) => p.role === "head_coach" || powiazani.has(p.id));
  }
  const kolejnosc = { head_coach: 0, sc_coach: 1, athlete: 2 } as const;
  return dozwoleni
    .map((p) => ({ id: p.id, nazwa: imieNazwisko(p), rola: p.role }))
    .sort((a, b) => kolejnosc[a.rola] - kolejnosc[b.rola] || a.nazwa.localeCompare(b.nazwa, "pl"));
}

/** Imiona i nazwiska do podpisów wiadomości (tylko osoby z rozmów, do których mam dostęp). */
export async function nazwyOsob(ids: string[]): Promise<Record<string, string>> {
  if (!ids.length) return {};
  const { data } = await createAdminClient().from("profiles").select("id, first_name, last_name, email").in("id", Array.from(new Set(ids)));
  return Object.fromEntries((data ?? []).map((p) => [p.id as string, imieNazwisko(p as never)]));
}

export async function nieprzeczytane(supabase: SupabaseClient): Promise<{ conversation_id: string; thread_key: string; liczba: number }[]> {
  const { data } = await supabase.rpc("nieprzeczytane");
  return ((data ?? []) as { conversation_id: string; thread_key: string; liczba: number }[]).map((x) => ({ ...x, liczba: Number(x.liczba) }));
}

export async function sumaNieprzeczytanych(): Promise<number> {
  try {
    return (await nieprzeczytane(await createClient())).reduce((s, x) => s + x.liczba, 0);
  } catch {
    return 0;
  }
}

/** Lista rozmów do panelu bocznego. */
export async function listaRozmow(ja: Profil): Promise<WpisListy[]> {
  const supabase = await createClient();
  const [osoby, { data: rozmowy }, { data: grupy }, nieprz] = await Promise.all([
    kontakty(ja),
    supabase.from("conversations").select("id, kind, group_id, user_a, user_b"),
    supabase.from("chat_groups").select("id, name").order("name"),
    nieprzeczytane(supabase),
  ]);
  const ids = (rozmowy ?? []).map((r) => r.id as string);
  const { data: ostatnie } = ids.length
    ? await supabase.from("messages").select("conversation_id, created_at").in("conversation_id", ids).order("created_at", { ascending: false }).limit(500)
    : { data: [] };
  const ostatniaW = new Map<string, string>();
  for (const m of ostatnie ?? []) if (!ostatniaW.has(m.conversation_id as string)) ostatniaW.set(m.conversation_id as string, m.created_at as string);
  const licz = (conv: string | null) => (conv ? nieprz.filter((x) => x.conversation_id === conv).reduce((s, x) => s + x.liczba, 0) : 0);

  const wpisy: WpisListy[] = [];
  for (const g of grupy ?? []) {
    const conv = (rozmowy ?? []).find((r) => r.kind === "group" && r.group_id === g.id);
    wpisy.push({
      klucz: `g:${g.id}`,
      rodzaj: "grupa",
      nazwa: g.name as string,
      podpis: ja.role === "athlete" ? "grupa – odpowiedzi widzi tylko trener" : "grupa",
      conversationId: (conv?.id as string) ?? null,
      nieprzeczytane: licz((conv?.id as string) ?? null),
      ostatnia: conv ? (ostatniaW.get(conv.id as string) ?? null) : null,
    });
  }
  for (const o of osoby) {
    const conv = (rozmowy ?? []).find((r) => r.kind === "direct" && (r.user_a === o.id || r.user_b === o.id));
    wpisy.push({
      klucz: `o:${o.id}`,
      rodzaj: "osoba",
      nazwa: o.nazwa,
      podpis: ROLA_PODPIS[o.rola],
      conversationId: (conv?.id as string) ?? null,
      nieprzeczytane: licz((conv?.id as string) ?? null),
      ostatnia: conv ? (ostatniaW.get(conv.id as string) ?? null) : null,
    });
  }
  // grupy na górze, potem osoby z ostatnią wiadomością
  return wpisy.sort(
    (a, b) =>
      (a.rodzaj === "grupa" ? 0 : 1) - (b.rodzaj === "grupa" ? 0 : 1) ||
      (b.nieprzeczytane > 0 ? 1 : 0) - (a.nieprzeczytane > 0 ? 1 : 0) ||
      (b.ostatnia ?? "").localeCompare(a.ostatnia ?? "")
  );
}

/** Odbiorcy powiadomienia o nowej wiadomości. */
export async function odbiorcyWiadomosci(conversationId: string, thread: string | null, nadawca: string): Promise<string[]> {
  const admin = createAdminClient();
  const { data: c } = await admin.from("conversations").select("kind, group_id, user_a, user_b").eq("id", conversationId).maybeSingle();
  if (!c) return [];
  if (c.kind === "direct") return [c.user_a, c.user_b].filter((x) => x !== nadawca) as string[];
  const [{ data: czl }, { data: glowni }] = await Promise.all([
    admin.from("chat_group_members").select("user_id, is_coach").eq("group_id", c.group_id),
    admin.from("profiles").select("id").eq("role", "head_coach").eq("is_active", true),
  ]);
  const trenerzy = [...(glowni ?? []).map((g) => g.id as string), ...(czl ?? []).filter((m) => m.is_coach).map((m) => m.user_id as string)];
  let wynik: string[];
  if (!thread) wynik = (czl ?? []).map((m) => m.user_id as string);
  else if (thread === nadawca) wynik = trenerzy;
  else wynik = [thread];
  return Array.from(new Set(wynik)).filter((x) => x !== nadawca);
}
