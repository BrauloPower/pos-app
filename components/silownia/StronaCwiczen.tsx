import { redirect } from "next/navigation";
import { Komunikat } from "@/components/Komunikat";
import { requireOnboarded } from "@/lib/auth";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { POLA_CWICZENIA, type Cwiczenie } from "@/lib/silownia/cwiczenia";
import { BibliotekaCwiczen } from "./BibliotekaCwiczen";

/** Wspólny ekran biblioteki ćwiczeń dla trenera głównego i motorycznego. */
export async function StronaCwiczen({ rola }: { rola: "head_coach" | "sc_coach" }) {
  await requireOnboarded(rola);
  const [ustawienia, supabase] = await Promise.all([getAppSettings(), createClient()]);
  if (!modulWidoczny(ustawienia, "trening_silowy", "trener")) redirect(rola === "head_coach" ? "/trener" : "/motoryczny");
  const { data, error } = await supabase.from("exercises").select(POLA_CWICZENIA).order("name");
  if (error) return <Komunikat rodzaj="blad">Nie udało się wczytać ćwiczeń. Odśwież stronę.</Komunikat>;
  return <BibliotekaCwiczen cwiczenia={(data ?? []) as unknown as Cwiczenie[]} mozeUsuwac={rola === "head_coach"} />;
}
