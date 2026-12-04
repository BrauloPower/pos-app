import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { importujHistorie } from "@/lib/intervals/import-historii";

export const maxDuration = 300;

// Import historii z intervals.icu, wywoływany przez pg_cron co 5 minut, dopóki są niezakończone zadania
// (tabela intervals_backfill). Ten sam sekret co /api/cron/sync.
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
  const wynik = await importujHistorie();
  return NextResponse.json(wynik);
}

export const POST = GET;
