"use server";

import { redirect } from "next/navigation";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { adresAplikacji } from "@/lib/site";

export type StanLogowania = { blad?: string; info?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function email(formData: FormData): string {
  return String(formData.get("email") ?? "").trim().toLowerCase();
}

/**
 * Linki z e-maili muszą działać także wtedy, gdy poczta otworzy je w innej przeglądarce niż ta, w której
 * ktoś o nie poprosił (np. aplikacja Gmail na telefonie). Klient z sesją (PKCE) wymaga tej samej przeglądarki
 * i w pozostałych przypadkach zużywa link bez zalogowania – dlatego tu używamy klienta bez ciasteczek.
 * Sesję z linku odbiera /auth/dolacz.
 */
function klientLinkow() {
  return createAnonClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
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

  const { error } = await klientLinkow().auth.signInWithOtp({
    email: adres,
    options: { shouldCreateUser: false, emailRedirectTo: `${await adresAplikacji()}/auth/dolacz` },
  });
  if (error) console.error("Link logowania:", error.code ?? error.message);
  // Ten sam komunikat niezależnie od wyniku – nie zdradzamy, czy konto istnieje.
  return { info: "Jeśli to konto istnieje, wysłaliśmy link do logowania. Sprawdź skrzynkę (także spam). Link zaloguje Cię w przeglądarce, w której go otworzysz." };
}

export async function resetujHaslo(_: StanLogowania, formData: FormData): Promise<StanLogowania> {
  const adres = email(formData);
  if (!EMAIL.test(adres)) return { blad: "Podaj poprawny adres e-mail." };

  const { error } = await klientLinkow().auth.resetPasswordForEmail(adres, {
    redirectTo: `${await adresAplikacji()}/auth/dolacz`,
  });
  if (error) console.error("Link nowego hasła:", error.code ?? error.message);
  return { info: "Jeśli to konto istnieje, wysłaliśmy link do ustawienia nowego hasła." };
}
