import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Biblioteka } from "./Biblioteka";

export const metadata = { title: "Biblioteka treningów" };

export default async function StronaBiblioteki() {
  await requireOnboarded("head_coach");
  const supabase = await createClient();
  const [{ data: treningi }, { data: kategorie }] = await Promise.all([
    supabase.from("workout_library").select("id, name, sport, category_id, subtype_id, description, steps, duration_secs, tss_est").order("name"),
    supabase.from("workout_categories").select("id, name, parent_id").order("sort").order("name"),
  ]);
  return <Biblioteka treningi={(treningi ?? []) as never} kategorie={(kategorie ?? []) as never} />;
}
