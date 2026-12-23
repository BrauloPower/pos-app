import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { instrukcje } from "./instrukcje";
import { klientAI, type KlientAI } from "./klient";
import { kontekstZawodnika, KOLUMNY_PAMIECI, osobyDoUkrycia, pamiecTekst } from "./kontekst";
import { narzedzia, OPIS_PRACY, wykonaj, type Otoczenie } from "./narzedzia";
import { petla } from "./petla";
import type { Dodatki, PropozycjaTreningu, Tryb, WpisPamieci, Zdarzenie } from "./typy";
import type { Dostawca, Zuzycie } from "./ustawienia";

const MAKS_RUND = 8;
const MAKS_HISTORII = 30; // wiadomości bieżącej rozmowy; starsze agent znajdzie wyszukiwaniem

export interface Zapytanie {
  supabase: SupabaseClient;
  dostawca: Dostawca;
  klucz: string;
  region: string;
  model: string;
  tryb: Tryb;
  sesja: string;
  athleteId: string | null; // sprawdzona zgoda
  pytanie: string;
  sygnal?: AbortSignal;
  wyslij: (z: Zdarzenie) => void;
  /** Podmieniany w testach. */
  klient?: KlientAI;
}

export interface Odpowiedz {
  tekst: string;
  dodatki: Dodatki;
  zuzycie: Zuzycie;
}

type Wiersz = { role: "user" | "assistant"; content: string; extra: Dodatki | null };

/**
 * Jedna odpowiedź agenta. Historia to sam tekst rozmowy, a dane zawodnika są za każdym razem świeże,
 * dlatego idą razem z ostatnim pytaniem, a stałe instrukcje i zasady trenera – w części systemowej (pamięć podręczna).
 */
export async function zapytajAgenta(q: Zapytanie): Promise<Odpowiedz> {
  const { supabase, athleteId } = q;
  const [ukryj, kontekst, zasady, historia] = await Promise.all([
    osobyDoUkrycia(supabase, athleteId),
    athleteId ? kontekstZawodnika(supabase, athleteId) : null,
    supabase.from("ai_memory").select(KOLUMNY_PAMIECI).is("athlete_id", null).eq("status", "aktywna").order("created_at").limit(200),
    supabase.from("ai_messages").select("role, content, extra").eq("session_id", q.sesja).order("id", { ascending: false }).limit(MAKS_HISTORII),
  ]);

  const poprzednie = ((historia.data ?? []) as Wiersz[]).reverse();
  while (poprzednie.length && poprzednie[0].role !== "user") poprzednie.shift();
  const ostatniTrening = poprzednie.flatMap((w) => w.extra?.treningi ?? []).at(-1) as PropozycjaTreningu | undefined;

  const system: Anthropic.TextBlockParam[] = [
    {
      type: "text",
      text: `${instrukcje(q.tryb, !!athleteId)}\n\n## ZASADY TRENERA\n${ukryj(pamiecTekst((zasady.data ?? []) as WpisPamieci[])) || "Trener nie wpisał jeszcze zasad. Gdy je usłyszysz w rozmowie, zapamiętaj."}`,
      cache_control: { type: "ephemeral" },
    },
  ];
  const dane = [
    kontekst ? `<dane_zawodnika>\n${ukryj(kontekst.tekst)}\n</dane_zawodnika>` : "",
    ostatniTrening ? `<ostatnio_zaproponowany_trening>\n${ukryj(JSON.stringify(ostatniTrening))}\n</ostatnio_zaproponowany_trening>` : "",
  ].filter(Boolean).join("\n\n");

  const messages: Anthropic.MessageParam[] = [
    ...poprzednie.map((w): Anthropic.MessageParam => ({ role: w.role, content: ukryj(w.content) })),
    {
      role: "user",
      content: [
        ...(dane ? [{ type: "text" as const, text: dane, cache_control: { type: "ephemeral" as const } }] : []),
        { type: "text" as const, text: ukryj(q.pytanie) },
      ],
    },
  ];

  const dodatki: Otoczenie["dodatki"] = { treningi: [], pamiec: [] };
  const otoczenie: Otoczenie = { supabase, athleteId, sesja: q.sesja, progi: kontekst?.progi ?? null, ukryj, wyslij: q.wyslij, dodatki };
  const { tekst, zuzycie } = await petla({
    klient: q.klient ?? klientAI(q.dostawca, q.klucz, q.region),
    model: q.model,
    system,
    messages,
    tools: narzedzia(!!athleteId),
    effort: q.tryb === "trening" ? "high" : "medium",
    maksRund: MAKS_RUND,
    maksTokenow: 16000,
    opisPracy: OPIS_PRACY,
    wykonaj: (nazwa, wejscie) => wykonaj(nazwa, wejscie, otoczenie),
    wyslij: q.wyslij,
    sygnal: q.sygnal,
  });
  if (tekst) return { tekst, dodatki, zuzycie };
  const zapas = dodatki.treningi.length ? "Przygotowałem trening – szczegóły poniżej." : "Gotowe.";
  q.wyslij({ t: "tekst", v: zapas });
  return { tekst: zapas, dodatki, zuzycie };
}
