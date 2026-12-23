import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { zapytajAsystenta } from "@/lib/ai/asystent";
import { kluczAI } from "@/lib/ai/klient";
import { odpowiedzStrumieniem } from "@/lib/ai/strumien";
import { ustawieniaAI } from "@/lib/ai/ustawienia";
import { dzisiaj } from "@/lib/daty";
import { zaleglosc } from "@/lib/platnosci";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { pobierzWskazniki } from "@/lib/wskazniki";
import { NAZWA_ASYSTENTA } from "@/lib/moduly";

export const maxDuration = 120;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const blad = (tekst: string, status: number) => NextResponse.json({ blad: tekst }, { status });

/** Pytanie zawodnika do asystenta. Zawsze o własne dane – identyfikator bierzemy z sesji, nie z zapytania. */
export async function POST(request: Request) {
  const ja = await getCurrentProfile();
  if (!ja || ja.role !== "athlete" || !ja.is_active || !ja.onboarded_at) return blad("Brak uprawnień.", 403);
  const b = (await request.json().catch(() => ({}))) as { tekst?: unknown; sesja?: unknown };
  const pytanie = typeof b.tekst === "string" ? b.tekst.trim().slice(0, 2000) : "";
  const sesja = typeof b.sesja === "string" && UUID.test(b.sesja) ? b.sesja : null;
  if (!pytanie || !sesja) return blad("Napisz pytanie.", 400);

  const ustawienia = await getAppSettings();
  const ust = ustawieniaAI(ustawienia.company.ai);
  if (!ust.polaczony || !modulWidoczny(ustawienia, "asystent", "zawodnik")) return blad("Asystent jest teraz wyłączony.", 409);

  const supabase = await createClient();
  const admin = createAdminClient();
  const [klucz, { data: zgoda }, zal, { data: moje }, widocznosc] = await Promise.all([
    kluczAI(ust.dostawca),
    supabase.rpc("ma_zgode_ai", { p_user: ja.id }),
    zaleglosc(supabase, ja.id),
    // Od wczoraj wystarczy: dzień liczymy w czasie polskim, a zapis jest w UTC
    supabase.from("asystent_wiadomosci").select("created_at").eq("athlete_id", ja.id).eq("role", "user").gte("created_at", new Date(Date.now() - 26 * 3600_000).toISOString()).limit(500),
    pobierzWskazniki(),
  ]);
  if (!klucz) return blad("Asystent jest teraz wyłączony.", 409);
  if (zgoda !== true) return blad("Asystent potrzebuje Twojej zgody: Konto → Prywatność i zgody.", 403);
  if (zal.blokada) return blad("Asystent wróci po opłaceniu zaległości.", 403);
  const dzis = dzisiaj();
  const ile = (moje ?? []).filter((m) => new Date(m.created_at as string).toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" }) === dzis).length;
  if (ile >= ust.limitZawodnika) return blad("Dzisiejszy limit pytań do asystenta się skończył. W pilnej sprawie napisz do trenera na czacie.", 429);

  return odpowiedzStrumieniem(ust.dostawca, async (wyslij) => {
    const o = await zapytajAsystenta({
      supabase, admin, athleteId: ja.id, dostawca: ust.dostawca, klucz, region: ust.region, model: ust.modelZawodnika,
      nazwa: NAZWA_ASYSTENTA, sesja, pytanie, wyslij,
      widoczny: (k) => widocznosc(k, "athlete"),
    });
    const wspolne = { session_id: sesja, athlete_id: ja.id };
    const { error } = await admin.from("asystent_wiadomosci").insert([
      { ...wspolne, role: "user", content: pytanie, extra: {}, usage: null },
      { ...wspolne, role: "assistant", content: o.tekst.slice(0, 30000), extra: o.wiadomosci.length ? { wiadomosci: o.wiadomosci } : {}, usage: o.zuzycie },
    ]);
    if (error) wyslij({ t: "blad", v: "Odpowiedź jest, ale nie udało się jej zapisać w historii." });
  });
}
