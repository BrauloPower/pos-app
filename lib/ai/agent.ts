import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { instrukcje } from "./instrukcje";
import { klientAI, type KlientAI } from "./klient";
import { kontekstZawodnika, KOLUMNY_PAMIECI, osobyDoUkrycia, pamiecTekst } from "./kontekst";
import { narzedzia, OPIS_PRACY, wykonaj, type Otoczenie } from "./narzedzia";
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

  const dodatki: Required<Dodatki> = { treningi: [], pamiec: [] };
  const zuzycie: Zuzycie = { model: q.model, wejscie: 0, wyjscie: 0, zapis: 0, odczyt: 0 };
  const otoczenie: Otoczenie = { supabase, athleteId, sesja: q.sesja, progi: kontekst?.progi ?? null, ukryj, wyslij: q.wyslij, dodatki };
  const klient = q.klient ?? klientAI(q.dostawca, q.klucz, q.region);
  const tools = narzedzia(!!athleteId);
  let tekst = "";
  const dopisz = (v: string) => {
    tekst += v;
    q.wyslij({ t: "tekst", v });
  };

  for (let runda = 0; runda < MAKS_RUND; runda++) {
    q.wyslij({ t: "stan", v: runda ? "Układam odpowiedź…" : "Analizuję…" });
    let nowyBlok = tekst.length > 0;
    const strumien = klient.messages.stream(
      {
        model: q.model,
        max_tokens: 16000,
        system,
        messages,
        tools,
        // w ostatniej rundzie agent musi już odpowiedzieć
        tool_choice: { type: runda === MAKS_RUND - 1 ? "none" : "auto" },
        output_config: { effort: q.tryb === "trening" ? "high" : "medium" },
      },
      { signal: q.sygnal }
    );
    strumien.on("text", (v) => {
      if (nowyBlok) dopisz("\n\n");
      nowyBlok = false;
      dopisz(v);
    });
    const odp = await strumien.finalMessage();
    zuzycie.wejscie += odp.usage.input_tokens;
    zuzycie.wyjscie += odp.usage.output_tokens;
    zuzycie.zapis += odp.usage.cache_creation_input_tokens ?? 0;
    zuzycie.odczyt += odp.usage.cache_read_input_tokens ?? 0;

    if (odp.stop_reason === "refusal") {
      dopisz(`${tekst ? "\n\n" : ""}Model odmówił odpowiedzi na to pytanie. Spróbuj zapytać inaczej.`);
      break;
    }
    if (odp.stop_reason === "max_tokens") {
      dopisz("\n\n(Odpowiedź ucięta – była za długa. Napisz „dokończ”.)");
      break;
    }
    if (odp.stop_reason !== "tool_use") break;

    // Bloki odpowiedzi (także myślenie) wracają bez zmian, inaczej model odrzuci kolejną rundę
    messages.push({ role: "assistant", content: odp.content });
    const wyniki: Anthropic.ToolResultBlockParam[] = [];
    for (const b of odp.content) {
      if (b.type !== "tool_use") continue;
      q.wyslij({ t: "stan", v: OPIS_PRACY[b.name] ?? "Pracuję…" });
      let r: { tresc: string; blad?: boolean };
      try {
        r = await wykonaj(b.name, b.input, otoczenie);
      } catch (e) {
        console.error("Narzędzie agenta:", b.name, e);
        r = { tresc: "Narzędzie zawiodło.", blad: true };
      }
      wyniki.push({ type: "tool_result", tool_use_id: b.id, content: r.tresc, ...(r.blad ? { is_error: true } : {}) });
    }
    messages.push({ role: "user", content: wyniki });
  }
  if (!tekst.trim()) dopisz(dodatki.treningi.length ? "Przygotowałem trening – szczegóły poniżej." : "Gotowe.");
  return { tekst: tekst.trim(), dodatki, zuzycie };
}
