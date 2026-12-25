import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { zapiszTrening } from "@/lib/silownia/trening-serwer";
import { createClient } from "@/lib/supabase/server";

// Zwykły adres zamiast akcji serwera: telefon wysyła wpisy także po wdrożeniu nowej wersji aplikacji.
export async function POST(req: Request) {
  const ja = await getCurrentProfile();
  if (ja?.role !== "athlete") return NextResponse.json({ blad: "Zaloguj się na konto zawodnika." }, { status: 401 });
  const dane = await req.json().catch(() => null);
  const { kod, ...w } = await zapiszTrening(await createClient(), ja.id, dane);
  return NextResponse.json(w, { status: kod ?? 200 });
}
