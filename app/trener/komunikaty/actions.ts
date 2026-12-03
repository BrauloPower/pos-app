"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { powiadom } from "@/lib/push";

type Stan = { ok?: string; blad?: string };

export async function wyslijKomunikat(_: Stan, fd: FormData): Promise<Stan> {
  const ja = await requireRole("head_coach");
  const title = String(fd.get("title") ?? "").trim().slice(0, 120);
  const body = String(fd.get("body") ?? "").trim().slice(0, 4000);
  const doKogo = String(fd.get("do") ?? "wszyscy");
  if (!title || !body) return { blad: "Podaj tytuł i treść." };
  const supabase = await createClient();

  let odbiorcy: string[] = [];
  let opis = "wszyscy zawodnicy";
  if (doKogo === "wszyscy") {
    const { data } = await supabase.from("profiles").select("id").eq("role", "athlete").eq("is_active", true);
    odbiorcy = (data ?? []).map((x) => x.id as string);
  } else if (doKogo.startsWith("g:")) {
    const [{ data }, { data: g }] = await Promise.all([
      supabase.from("chat_group_members").select("user_id, is_coach, profiles(role)").eq("group_id", doKogo.slice(2)),
      supabase.from("chat_groups").select("name").eq("id", doKogo.slice(2)).maybeSingle(),
    ]);
    odbiorcy = (data ?? []).filter((m) => (m.profiles as { role?: string } | null)?.role === "athlete").map((m) => m.user_id as string);
    opis = `grupa ${g?.name ?? ""}`;
  } else {
    odbiorcy = fd.getAll("zawodnik").map(String);
    opis = `wybrani zawodnicy (${odbiorcy.length})`;
  }
  if (!odbiorcy.length) return { blad: "Brak odbiorców." };

  const { data: k, error } = await supabase.from("announcements").insert({ author_id: ja.id, title, body, audience: opis }).select("id").single();
  if (error || !k) return { blad: "Nie udało się wysłać komunikatu." };
  const { error: e2 } = await supabase.from("announcement_recipients").insert(odbiorcy.map((athlete_id) => ({ announcement_id: k.id, athlete_id })));
  if (e2) return { blad: "Komunikat zapisany, ale nie udało się dodać odbiorców." };
  after(() => powiadom(odbiorcy, "komunikaty", { title, body: body.slice(0, 140), url: "/zawodnik", tag: `komunikat-${k.id}` }));
  revalidatePath("/trener/komunikaty");
  return { ok: `Wysłano do: ${opis}.` };
}

export async function usunKomunikat(id: string): Promise<Stan> {
  await requireRole("head_coach");
  const { error } = await (await createClient()).from("announcements").delete().eq("id", id);
  revalidatePath("/trener/komunikaty");
  return error ? { blad: "Nie udało się usunąć." } : { ok: "Usunięto." };
}
