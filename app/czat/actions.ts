"use server";

import { after } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { KOLUMNY_WIADOMOSCI, nazwyOsob, odbiorcyWiadomosci, type Wiadomosc } from "@/lib/czat";
import { powiadom } from "@/lib/push";
import { imieNazwisko } from "@/lib/format";

type Wynik = { ok?: string; blad?: string };
const UUID = /^[0-9a-f-]{36}$/i;

/** Rozmowa 1:1 z osobą (tworzy przy pierwszym otwarciu). */
export async function otworzRozmowe(userId: string): Promise<{ id?: string; blad?: string }> {
  if (!UUID.test(userId)) return { blad: "Nieprawidłowa osoba." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rozmowa_z", { p_user: userId });
  return error || !data ? { blad: "Nie możesz pisać do tej osoby." } : { id: data as string };
}

/** Wiadomości rozmowy / wątku. W grupie: thread='' – kanał trenera; uuid – prywatny wątek zawodnika; 'moj' – widok zawodnika (kanał + jego wątek). */
export async function wiadomosci(conversationId: string, thread: string, przed?: string): Promise<{ lista: Wiadomosc[]; nazwy: Record<string, string> }> {
  const ja = await getCurrentProfile();
  if (!ja || !UUID.test(conversationId)) return { lista: [], nazwy: {} };
  const supabase = await createClient();
  let q = supabase.from("messages").select(KOLUMNY_WIADOMOSCI).eq("conversation_id", conversationId);
  if (thread === "") q = q.is("thread_athlete_id", null);
  else if (thread === "moj") q = q.or(`thread_athlete_id.is.null,thread_athlete_id.eq.${ja.id}`);
  else if (UUID.test(thread)) q = q.eq("thread_athlete_id", thread);
  if (przed) q = q.lt("created_at", przed);
  const { data } = await q.order("created_at", { ascending: false }).limit(80);
  const lista = ((data ?? []) as Wiadomosc[]).reverse();
  return { lista, nazwy: await nazwyOsob(lista.map((m) => m.sender_id)) };
}

export async function oznaczPrzeczytane(conversationId: string, watki: string[]): Promise<void> {
  const ja = await getCurrentProfile();
  if (!ja || !UUID.test(conversationId)) return;
  const supabase = await createClient();
  const teraz = new Date().toISOString();
  await supabase
    .from("conversation_reads")
    .upsert(watki.map((t) => ({ conversation_id: conversationId, user_id: ja.id, thread_key: t, last_read_at: teraz })));
}

/** Link do wgrania załącznika (bezpośrednio do magazynu – omija limit wielkości zapytania). */
export async function linkDoZalacznika(conversationId: string, thread: string | null, nazwa: string, rozmiar: number): Promise<{ path?: string; token?: string; blad?: string }> {
  const ja = await getCurrentProfile();
  if (!ja || !UUID.test(conversationId)) return { blad: "Zaloguj się ponownie." };
  if (rozmiar > 15 * 1024 * 1024) return { blad: "Plik jest za duży (maks. 15 MB)." };
  const supabase = await createClient();
  const { data: moze } = await supabase.rpc("moze_pisac", { p_conv: conversationId, p_thread: thread || null });
  if (!moze) return { blad: "Nie możesz pisać w tej rozmowie." };
  const bezpieczna = nazwa.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-80) || "plik";
  const path = `${conversationId}/${crypto.randomUUID()}-${bezpieczna}`;
  const { data, error } = await createAdminClient().storage.from("czat").createSignedUploadUrl(path);
  return error || !data ? { blad: "Nie udało się przygotować wysyłki pliku." } : { path: data.path, token: data.token };
}

export async function wyslijWiadomosc(d: {
  conversationId: string;
  thread: string | null;
  body: string;
  zalacznik?: { path: string; name: string; mime: string; size: number } | null;
}): Promise<{ wiadomosc?: Wiadomosc; blad?: string }> {
  const ja = await getCurrentProfile();
  if (!ja || !UUID.test(d.conversationId)) return { blad: "Zaloguj się ponownie." };
  const body = d.body.trim().slice(0, 4000);
  const zal = d.zalacznik && d.zalacznik.path.startsWith(`${d.conversationId}/`) ? d.zalacznik : null;
  if (!body && !zal) return { blad: "Pusta wiadomość." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .insert({
      conversation_id: d.conversationId,
      sender_id: ja.id,
      thread_athlete_id: d.thread || null,
      body: body || null,
      attachment_path: zal?.path ?? null,
      attachment_name: zal?.name.slice(0, 120) ?? null,
      attachment_mime: zal?.mime.slice(0, 80) ?? null,
      attachment_size: zal?.size ?? null,
    })
    .select(KOLUMNY_WIADOMOSCI)
    .single();
  if (error || !data) return { blad: "Nie udało się wysłać wiadomości." };

  const odbiorcy = await odbiorcyWiadomosci(d.conversationId, d.thread || null, ja.id);
  const { data: c } = await supabase.from("conversations").select("kind, group_id, chat_groups(name)").eq("id", d.conversationId).maybeSingle();
  const grupa = (c?.chat_groups as { name?: string } | null)?.name;
  after(() =>
    powiadom(odbiorcy, "chat", {
    title: grupa ? `${grupa} · ${imieNazwisko(ja)}` : imieNazwisko(ja),
    body: body ? body.slice(0, 140) : `📎 ${zal?.name ?? "załącznik"}`,
    url: `/czat?r=${d.conversationId}${d.thread ? `&w=${d.thread}` : ""}`,
    tag: `czat-${d.conversationId}`,
    })
  );
  return { wiadomosc: data as Wiadomosc };
}

export async function nazwy(ids: string[]): Promise<Record<string, string>> {
  const ja = await getCurrentProfile();
  if (!ja) return {};
  // tylko nadawcy wiadomości, które widzę (RLS)
  const supabase = await createClient();
  const { data } = await supabase.from("messages").select("sender_id").in("sender_id", ids.filter((x) => UUID.test(x)).slice(0, 50)).limit(200);
  return nazwyOsob((data ?? []).map((m) => m.sender_id as string));
}
