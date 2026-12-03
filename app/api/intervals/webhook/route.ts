import { NextResponse } from "next/server";
import { synchronizuj } from "@/lib/intervals/sync";

export const maxDuration = 300;

// Webhook intervals.icu (wymaga aplikacji zarejestrowanej w intervals.icu › Settings › Manage App).
// Zdarzenia: ACTIVITY_UPLOADED, ACTIVITY_ANALYZED, CALENDAR_UPDATED, SPORT_SETTINGS_UPDATED.
export async function POST(request: Request) {
  const sekret = process.env.INTERVALS_WEBHOOK_SECRET;
  const body = (await request.json().catch(() => null)) as {
    secret?: string;
    events?: { athlete_id?: string; type?: string }[];
  } | null;

  if (!sekret || !body || body.secret !== sekret) {
    return NextResponse.json({ blad: "Brak uprawnień" }, { status: 401 });
  }

  const zawodnicy = new Set(
    (body.events ?? [])
      .filter((e) => e.athlete_id && ["ACTIVITY_UPLOADED", "ACTIVITY_ANALYZED", "CALENDAR_UPDATED", "SPORT_SETTINGS_UPDATED", "WELLNESS_UPDATED"].includes(e.type ?? ""))
      .map((e) => String(e.athlete_id))
  );
  for (const iid of zawodnicy) {
    const id = iid.startsWith("i") ? iid : `i${iid}`;
    await synchronizuj({ wyzwalacz: "webhook", intervalsId: id, dni: 2 });
  }
  return NextResponse.json({ ok: true, zawodnicy: zawodnicy.size });
}
