import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { synchronizuj } from "@/lib/intervals/sync";

export const maxDuration = 300;

// Synchronizacja z harmonogramu (Supabase pg_cron co 30 minut).
// Wymaga nagłówka Authorization: Bearer <sekret>. Sekret: zmienna CRON_SECRET albo – gdy jej nie ma –
// wartość 'cron_secret' w Supabase Vault (sprawdzana funkcją sprawdz_sekret_cron).
async function sekretPoprawny(podany: string): Promise<boolean> {
  if (!podany) return false;
  if (process.env.CRON_SECRET && podany === process.env.CRON_SECRET) return true;
  const { data } = await createAdminClient().rpc("sprawdz_sekret_cron", { p_sekret: podany });
  return data === true;
}

export async function GET(request: NextRequest) {
  const naglowek = request.headers.get("authorization") ?? "";
  const podany = naglowek.startsWith("Bearer ") ? naglowek.slice(7) : "";
  if (!(await sekretPoprawny(podany))) {
    return NextResponse.json({ blad: "Brak uprawnień" }, { status: 401 });
  }
  const wynik = await synchronizuj({ wyzwalacz: "cron" });
  return NextResponse.json(wynik);
}

export const POST = GET;
