import { cookies } from "next/headers";
import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CIASTKO_KALENDARZA, czytajKalendarz } from "@/lib/plan/ostatni-kalendarz";
import { Biblioteka } from "./Biblioteka";

export const metadata = { title: "Biblioteka treningów" };

export default async function StronaBiblioteki({ searchParams }: { searchParams: Promise<{ z?: string; w?: string }> }) {
  await requireOnboarded("head_coach");
  const supabase = await createClient();
  const { z, w } = await searchParams;
  const plan = czytajKalendarz(z && w ? `${z}_${w}` : (await cookies()).get(CIASTKO_KALENDARZA)?.value);
  const [{ data: treningi }, { data: kategorie }, { data: zawodnik }] = await Promise.all([
    supabase.from("workout_library").select("id, name, sport, category_id, subtype_id, description, steps, exercises, duration_secs, tss_est").order("name"),
    supabase.from("workout_categories").select("id, name, parent_id").order("sort").order("name"),
    plan ? supabase.from("profiles").select("first_name, last_name, email").eq("id", plan.z).eq("role", "athlete").eq("is_active", true).maybeSingle() : { data: null },
  ]);
  const powrot = plan && zawodnik ? { href: `/trener/kalendarz?z=${plan.z}&w=${plan.w}`, nazwa: imieNazwisko(zawodnik) } : null;
  return <Biblioteka powrot={powrot} treningi={(treningi ?? []) as never} kategorie={(kategorie ?? []) as never} />;
}
