import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Powrót z logowania Google / Apple. Konto bez zaproszenia jest odrzucane w bazie
// (trigger handle_new_user), więc obca osoba nie założy tu konta.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const opis = searchParams.get("error_description") ?? "";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/`);
  }

  const blad = /database error|zaproszenie/i.test(opis) ? "brak-zaproszenia" : "link-nieaktywny";
  return NextResponse.redirect(`${origin}/login?blad=${blad}`);
}
