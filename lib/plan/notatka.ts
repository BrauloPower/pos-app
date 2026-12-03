import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dodajDni, dzisiaj, poniedzialek, STREFA } from "@/lib/daty";

function godzinaWarszawa(): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: STREFA, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
}

/**
 * Tydzień (poniedziałek), za który zawodnik musi teraz wypełnić notatkę, albo null.
 * Niedziela: po pierwszym treningu tego dnia, najpóźniej od 18:00. Pon–sob: brak notatki za poprzedni tydzień.
 * Nie dotyczy tygodni przed pierwszym uruchomieniem aplikacji przez zawodnika.
 */
export async function wymaganaNotatka(
  supabase: SupabaseClient,
  athleteId: string,
  onboardedAt: string | null
): Promise<string | null> {
  if (!onboardedAt) return null;
  const dzis = dzisiaj();
  const niedziela = new Date(dzis + "T12:00:00Z").getUTCDay() === 0;
  const tydzien = niedziela ? poniedzialek(dzis) : dodajDni(poniedzialek(dzis), -7);
  const koniecTygodnia = dodajDni(tydzien, 6);
  const dzienStartu = new Intl.DateTimeFormat("en-CA", { timeZone: STREFA }).format(new Date(onboardedAt));
  if (dzienStartu >= koniecTygodnia) return null;

  const { data: jest } = await supabase
    .from("weekly_notes")
    .select("week_start")
    .eq("athlete_id", athleteId)
    .eq("week_start", tydzien)
    .maybeSingle();
  if (jest) return null;

  if (niedziela && godzinaWarszawa() < 18) {
    const { count } = await supabase.from("activities").select("id", { count: "exact", head: true }).eq("athlete_id", athleteId).eq("day", dzis);
    if (!count) return null;
  }
  return tydzien;
}
