"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DYSCYPLINY } from "@/lib/moduly";
import { wersjaZgody, ZGODY, zgodyNaStart } from "@/lib/zgody";

export type StanOnboardingu = { blad?: string };

const tekst = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max) || null;

export async function zakonczOnboarding(_: StanOnboardingu, fd: FormData): Promise<StanOnboardingu> {
  const profil = await requireRole("head_coach", "sc_coach", "athlete");
  const supabase = await createClient();

  const imie = tekst(fd, "first_name", 80);
  const nazwisko = tekst(fd, "last_name", 80);
  if (!imie || !nazwisko) return { blad: "Podaj imię i nazwisko." };

  const typy = zgodyNaStart(profil.role);
  for (const t of typy) {
    if (ZGODY[t].wymagana(profil.role) && fd.get(`zgoda_${t}`) !== "on") {
      return { blad: `Zaznacz wymaganą zgodę: ${ZGODY[t].tytul}.` };
    }
  }

  if (profil.role === "athlete") {
    const dozwolone = new Set<string>(DYSCYPLINY.map((d) => d.klucz));
    const sports = fd.getAll("sports").map(String).filter((s) => dozwolone.has(s));
    if (sports.length === 0) return { blad: "Wybierz co najmniej jedną dyscyplinę." };
    const plec = tekst(fd, "sex", 1);
    const { error } = await supabase
      .from("athlete_profiles")
      .update({
        sports,
        birth_date: tekst(fd, "birth_date", 10),
        sex: plec === "K" || plec === "M" ? plec : null,
        city: tekst(fd, "city", 80),
        goals: tekst(fd, "goals", 1000),
      })
      .eq("athlete_id", profil.id);
    if (error) return { blad: "Nie udało się zapisać profilu zawodnika." };
  }

  const { error: bladZgod } = await supabase.from("consents").insert(
    typy.map((t) => ({
      user_id: profil.id,
      type: t,
      granted: fd.get(`zgoda_${t}`) === "on",
      document_version: wersjaZgody(t),
    }))
  );
  if (bladZgod) return { blad: "Nie udało się zapisać zgód." };

  const { error } = await supabase
    .from("profiles")
    .update({ first_name: imie, last_name: nazwisko, phone: tekst(fd, "phone", 30), onboarded_at: new Date().toISOString() })
    .eq("id", profil.id);
  if (error) return { blad: "Nie udało się zapisać profilu." };

  redirect("/");
}
