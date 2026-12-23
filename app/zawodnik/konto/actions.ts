"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { wersjaZgody } from "@/lib/zgody";

/** Zawodnik udziela lub wycofuje zgodę (dopisanie wpisu do dziennika zgód). */
export async function zmienZgode(fd: FormData): Promise<void> {
  const ja = await requireRole("athlete");
  const typ = String(fd.get("typ"));
  if (typ !== "health_data" && typ !== "cycle_phase" && typ !== "ai") return;
  const supabase = await createClient();
  await supabase.from("consents").insert({
    user_id: ja.id,
    type: typ,
    granted: fd.get("udziel") === "true",
    document_version: wersjaZgody(typ),
  });
  revalidatePath("/zawodnik/konto");
  revalidatePath("/zawodnik");
}
