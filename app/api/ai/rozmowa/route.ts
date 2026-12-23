import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { zapytajAgenta } from "@/lib/ai/agent";
import { kluczAI, opisBledu } from "@/lib/ai/klient";
import type { Tryb, Zdarzenie } from "@/lib/ai/typy";
import { ustawieniaAI } from "@/lib/ai/ustawienia";
import { getAppSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const blad = (tekst: string, status: number) => NextResponse.json({ blad: tekst }, { status });

/** Pytanie do agenta. Odpowiedź płynie wierszami JSON (typ Zdarzenie). Tylko trener główny. */
export async function POST(request: Request) {
  const ja = await getCurrentProfile();
  if (!ja || ja.role !== "head_coach" || !ja.is_active) return blad("Brak uprawnień.", 403);
  const b = (await request.json().catch(() => ({}))) as { tekst?: unknown; zawodnik?: unknown; sesja?: unknown; tryb?: unknown };
  const pytanie = typeof b.tekst === "string" ? b.tekst.trim().slice(0, 8000) : "";
  const sesja = typeof b.sesja === "string" && UUID.test(b.sesja) ? b.sesja : null;
  const zawodnik = typeof b.zawodnik === "string" && UUID.test(b.zawodnik) ? b.zawodnik : null;
  const tryb: Tryb = b.tryb === "trening" ? "trening" : "analiza";
  if (!pytanie || !sesja) return blad("Napisz pytanie.", 400);

  const ust = ustawieniaAI((await getAppSettings()).company.ai);
  const klucz = ust.polaczony ? await kluczAI(ust.dostawca) : null;
  if (!klucz) return blad("Agent nie jest jeszcze połączony. Zrób to w zakładce Agent AI.", 409);

  const supabase = await createClient();
  if (zawodnik) {
    const { data: zgoda } = await supabase.rpc("ma_zgode_ai", { p_user: zawodnik });
    if (zgoda !== true) return blad("Ten zawodnik nie wyraził zgody na analizę z pomocą AI.", 403);
  }

  const koder = new TextEncoder();
  const strumien = new ReadableStream<Uint8Array>({
    async start(kontroler) {
      let otwarty = true;
      const wyslij = (z: Zdarzenie) => {
        if (!otwarty) return;
        try {
          kontroler.enqueue(koder.encode(`${JSON.stringify(z)}\n`));
        } catch {
          otwarty = false; // trener zamknął okno; odpowiedź i tak zapiszemy
        }
      };
      try {
        const wspolne = { session_id: sesja, athlete_id: zawodnik, mode: tryb };
        const o = await zapytajAgenta({ supabase, dostawca: ust.dostawca, klucz, region: ust.region, model: ust.model, tryb, sesja, athleteId: zawodnik, pytanie, wyslij });
        // Pytanie i odpowiedź zapisujemy razem, żeby nieudana próba nie zostawiała w historii pytania bez odpowiedzi
        const { error } = await supabase.from("ai_messages").insert([
          { ...wspolne, role: "user", content: pytanie, extra: {}, usage: null },
          { ...wspolne, role: "assistant", content: o.tekst.slice(0, 60000), extra: o.dodatki, usage: o.zuzycie },
        ]);
        if (error) wyslij({ t: "blad", v: "Odpowiedź jest, ale nie udało się jej zapisać w historii." });
        wyslij({ t: "koniec" });
      } catch (e) {
        wyslij({ t: "blad", v: opisBledu(e, ust.dostawca) });
      } finally {
        if (otwarty) {
          try {
            kontroler.close();
          } catch {}
        }
      }
    },
  });
  return new Response(strumien, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
