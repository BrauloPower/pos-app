"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function oznaczKomunikat(id: string): Promise<void> {
  const ja = await requireRole("athlete");
  await (await createClient())
    .from("announcement_recipients")
    .update({ read_at: new Date().toISOString() })
    .eq("announcement_id", id)
    .eq("athlete_id", ja.id);
  revalidatePath("/zawodnik", "layout");
}
