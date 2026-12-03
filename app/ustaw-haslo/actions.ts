"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { bezpiecznaSciezka } from "@/lib/site";

export type StanHasla = { blad?: string };

export async function ustawHaslo(_: StanHasla, formData: FormData): Promise<StanHasla> {
  const haslo = String(formData.get("haslo") ?? "");
  const powtorz = String(formData.get("powtorz") ?? "");
  const dalej = bezpiecznaSciezka(String(formData.get("dalej") ?? "/"));

  if (haslo.length < 10) return { blad: "Hasło musi mieć co najmniej 10 znaków." };
  if (haslo !== powtorz) return { blad: "Hasła nie są takie same." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: haslo });
  if (error) {
    return {
      blad: /weak|pwned|leaked/i.test(error.message)
        ? "To hasło jest zbyt słabe albo znane z wycieków. Wybierz inne."
        : "Nie udało się zapisać hasła. Spróbuj ponownie.",
    };
  }
  redirect(dalej);
}
