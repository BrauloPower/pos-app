import { NextResponse, type NextRequest } from "next/server";
import { synchronizuj } from "@/lib/intervals/sync";

export const maxDuration = 300;

// Synchronizacja z harmonogramu (Supabase pg_cron albo Vercel Cron).
// Wymaga nagłówka Authorization: Bearer <CRON_SECRET>.
export async function GET(request: NextRequest) {
  const sekret = process.env.CRON_SECRET;
  if (!sekret || request.headers.get("authorization") !== `Bearer ${sekret}`) {
    return NextResponse.json({ blad: "Brak uprawnień" }, { status: 401 });
  }
  const wynik = await synchronizuj({ wyzwalacz: "cron" });
  return NextResponse.json(wynik);
}

export const POST = GET;
