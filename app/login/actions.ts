"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adresAplikacji } from "@/lib/site";

export type StanLogowania = { blad?: string; info?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function email(formData: FormData): string {
  return String(formData.get("email") ?? "").trim().toLowerCase();
}

export async function zalogujHaslem(_: StanLogowania, formData: FormData): Promise<StanLogowania> {
  const adres = email(formData);
  const haslo = String(formData.get("haslo") ?? "");
  if (!EMAIL.test(adres) || !haslo) return { blad: "Podaj e-mail i hasło." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: adres, password: haslo });
  if (error) return { blad: "Nieprawidłowy e-mail lub hasło. Możesz też zalogować się linkiem z e-maila." };
  redirect("/");
}

export async function wyslijLink(_: StanLogowania, formData: FormData): Promise<StanLogowania> {
  const adres = email(formData);
  if (!EMAIL.test(adres)) return { blad: "Podaj poprawny adres e-mail." };

  const supabase = await createClient();
  await supabase.auth.signInWithOtp({
    email: adres,
    options: { shouldCreateUser: false, emailRedirectTo: `${await adresAplikacji()}/auth/confirm` },
  });
  // Ten sam komunikat niezależnie od wyniku – nie zdradzamy, czy konto istnieje.
  return { info: "Jeśli to konto istnieje, wysłaliśmy link do logowania. Sprawdź skrzynkę (także spam)." };
}

export async function resetujHaslo(_: StanLogowania, formData: FormData): Promise<StanLogowania> {
  const adres = email(formData);
  if (!EMAIL.test(adres)) return { blad: "Podaj poprawny adres e-mail." };

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(adres, {
    redirectTo: `${await adresAplikacji()}/auth/confirm?next=/ustaw-haslo`,
  });
  return { info: "Jeśli to konto istnieje, wysłaliśmy link do ustawienia nowego hasła." };
}
