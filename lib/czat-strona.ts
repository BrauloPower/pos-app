import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { imieNazwisko } from "@/lib/format";
import { listaRozmow, nieprzeczytane } from "@/lib/czat";
import { wiadomosci } from "@/app/czat/actions";
import type { Aktywna } from "@/components/czat/Czat";
import type { Profil } from "@/lib/types";

/** Dane strony czatu dla dowolnej roli. */
export async function daneCzatu(ja: Profil, q: { k?: string; r?: string; w?: string }) {
  let lista = await listaRozmow(ja);
  let klucz = q.k ?? (q.r ? lista.find((x) => x.conversationId === q.r)?.klucz : undefined);
  const wpis = klucz ? lista.find((x) => x.klucz === klucz) : undefined;
  if (!wpis) return { lista, aktywna: null };
  klucz = wpis.klucz;

  const supabase = await createClient();
  let conversationId = wpis.conversationId;
  if (!conversationId && wpis.rodzaj === "osoba") {
    const { data } = await supabase.rpc("rozmowa_z", { p_user: klucz.slice(2) });
    conversationId = (data as string | null) ?? null;
    if (conversationId) lista = lista.map((x) => (x.klucz === klucz ? { ...x, conversationId } : x));
  }
  if (!conversationId) return { lista, aktywna: null };

  let thread = "";
  let watki: Aktywna["watki"] = null;
  let moznaPisac = true;
  if (wpis.rodzaj === "grupa") {
    const groupId = klucz.slice(2);
    const admin = createAdminClient();
    const { data: czl } = await admin
      .from("chat_group_members")
      .select("user_id, is_coach, profiles(first_name, last_name, email, role)")
      .eq("group_id", groupId);
    const prowadze = ja.role === "head_coach" || (czl ?? []).some((m) => m.user_id === ja.id && m.is_coach);
    if (prowadze) {
      const nieprz = (await nieprzeczytane(supabase)).filter((x) => x.conversation_id === conversationId);
      const ile = (k: string) => nieprz.find((x) => x.thread_key === k)?.liczba ?? 0;
      watki = [
        { id: "", nazwa: "Kanał grupy (do wszystkich)", nieprzeczytane: ile("") },
        ...(czl ?? [])
          .filter((m) => !m.is_coach)
          .map((m) => ({ id: m.user_id as string, nazwa: imieNazwisko(m.profiles as never), nieprzeczytane: ile(m.user_id as string) }))
          .sort((a, b) => b.nieprzeczytane - a.nieprzeczytane || a.nazwa.localeCompare(b.nazwa, "pl")),
      ];
      thread = q.w && watki.some((w) => w.id === q.w) ? q.w : "";
    } else {
      thread = "moj";
    }
    moznaPisac = prowadze || (czl ?? []).some((m) => m.user_id === ja.id);
  }

  const { lista: wiad, nazwy } = await wiadomosci(conversationId, thread);
  const aktywna: Aktywna = { klucz, rodzaj: wpis.rodzaj, nazwa: wpis.nazwa, conversationId, thread, watki, moznaPisac, lista: wiad, nazwy };
  return { lista, aktywna };
}
