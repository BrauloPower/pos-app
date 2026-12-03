import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profil, Rola } from "@/lib/types";

export const STRONA_STARTOWA: Record<Rola, string> = {
  head_coach: "/trener",
  sc_coach: "/motoryczny",
  athlete: "/zawodnik",
};

/** Zalogowany użytkownik i jego profil (null, gdy brak sesji lub profilu). */
export const getCurrentProfile = cache(async (): Promise<Profil | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return (data as Profil | null) ?? null;
});

/**
 * Wymaga zalogowania i jednej z ról. Interfejs to tylko pierwsza warstwa –
 * właściwą ochronę danych zapewnia RLS w bazie.
 */
export async function requireRole(...role: Rola[]): Promise<Profil> {
  const profil = await getCurrentProfile();
  if (!profil) redirect("/login");
  if (!profil.is_active) redirect("/login?blad=konto-nieaktywne");
  if (!role.includes(profil.role)) redirect(STRONA_STARTOWA[profil.role]);
  return profil;
}

/** Jak requireRole, ale dodatkowo wymaga ukończonego pierwszego uruchomienia. */
export async function requireOnboarded(...role: Rola[]): Promise<Profil> {
  const profil = await requireRole(...role);
  if (!profil.onboarded_at) redirect("/onboarding");
  return profil;
}

export { imieNazwisko, inicjaly } from "@/lib/format";
