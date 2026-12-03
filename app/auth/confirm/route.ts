import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { bezpiecznaSciezka } from "@/lib/site";

// Linki z e-maili (zaproszenie, logowanie linkiem, reset hasła).
// Szablony e-maili w Supabase muszą wskazywać na:
//   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=<invite|email|recovery>
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const domyslnie = type === "invite" ? "/ustaw-haslo?powitanie=1" : type === "recovery" ? "/ustaw-haslo" : "/";
  const next = bezpiecznaSciezka(searchParams.get("next"), domyslnie);

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  return NextResponse.redirect(`${origin}/login?blad=link-nieaktywny`);
}
