import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { synchronizuj } from "@/lib/intervals/sync";

export const maxDuration = 300;

// Ręczna synchronizacja („Synchronizuj teraz”) – tylko trener główny.
export async function POST(request: Request) {
  const ja = await getCurrentProfile();
  if (!ja || ja.role !== "head_coach" || !ja.is_active) {
    return NextResponse.json({ blad: "Brak uprawnień" }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as { athleteId?: string; dni?: number };
  const dni = typeof body.dni === "number" ? Math.min(Math.max(body.dni, 1), 90) : undefined;
  const wynik = await synchronizuj({ wyzwalacz: "manual", athleteId: body.athleteId, dni });
  return NextResponse.json(wynik);
}
