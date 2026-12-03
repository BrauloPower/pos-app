import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { bezpiecznaSciezka } from "@/lib/site";

// Linki z e-maili: logowanie linkiem i reset hasła.
// Działa z domyślnymi szablonami Supabase (?code=) i z własnymi szablonami
// ({{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=...), gdy podłączysz SMTP.
// Zaproszenia trafiają na /auth/dolacz.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const domyslnie = type === "invite" ? "/ustaw-haslo?powitanie=1" : type === "recovery" ? "/ustaw-haslo" : "/";
  const next = bezpiecznaSciezka(searchParams.get("next"), domyslnie);

  const code = searchParams.get("code");
  const supabase = await createClient();

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  } else if (code) {
    // Domyślne szablony Supabase: link prowadzi przez Supabase i wraca tu z ?code=
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  return NextResponse.redirect(`${origin}/login?blad=link-nieaktywny`);
}
