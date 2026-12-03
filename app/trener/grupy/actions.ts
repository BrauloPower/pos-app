"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type Stan = { ok?: string; blad?: string };

function odswiez() {
  revalidatePath("/trener/grupy");
  revalidatePath("/trener/czat");
}

export async function utworzGrupe(_: Stan, fd: FormData): Promise<Stan> {
  const ja = await requireRole("head_coach");
  const name = String(fd.get("name") ?? "").trim().slice(0, 60);
  if (!name) return { blad: "Podaj nazwę grupy." };
  const { error } = await (await createClient()).from("chat_groups").insert({ name, created_by: ja.id });
  odswiez();
  return error ? { blad: "Nie udało się utworzyć grupy." } : { ok: `Utworzono grupę „${name}”.` };
}

export async function zmienNazweGrupy(_: Stan, fd: FormData): Promise<Stan> {
  await requireRole("head_coach");
  const name = String(fd.get("name") ?? "").trim().slice(0, 60);
  if (!name) return { blad: "Podaj nazwę." };
  const { error } = await (await createClient()).from("chat_groups").update({ name }).eq("id", String(fd.get("id")));
  odswiez();
  return error ? { blad: "Nie udało się zapisać." } : { ok: "Zapisano." };
}

export async function usunGrupe(id: string): Promise<Stan> {
  await requireRole("head_coach");
  const { error } = await (await createClient()).from("chat_groups").delete().eq("id", id);
  odswiez();
  return error ? { blad: "Nie udało się usunąć." } : { ok: "Usunięto grupę." };
}

/** Skład grupy: zaznaczeni zawodnicy + prowadzący (trenerzy motoryczni). */
export async function zapiszSklad(_: Stan, fd: FormData): Promise<Stan> {
  await requireRole("head_coach");
  const groupId = String(fd.get("id"));
  const czlonkowie = fd.getAll("czlonek").map(String);
  const prowadzacy = new Set(fd.getAll("prowadzacy").map(String));
  const supabase = await createClient();
  const wiersze = Array.from(new Set([...czlonkowie, ...prowadzacy])).map((user_id) => ({ group_id: groupId, user_id, is_coach: prowadzacy.has(user_id) }));
  const { error: e1 } = await supabase.from("chat_group_members").delete().eq("group_id", groupId);
  const { error: e2 } = wiersze.length ? await supabase.from("chat_group_members").insert(wiersze) : { error: null };
  odswiez();
  return e1 || e2 ? { blad: "Nie udało się zapisać składu." } : { ok: `Zapisano skład (${wiersze.length} os.).` };
}
