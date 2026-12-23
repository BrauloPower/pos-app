import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { KlientAI } from "./klient";
import type { Zdarzenie } from "./typy";
import type { Zuzycie } from "./ustawienia";

export interface Petla {
  klient: KlientAI;
  model: string;
  system: Anthropic.TextBlockParam[];
  messages: Anthropic.MessageParam[];
  tools: Anthropic.Tool[];
  effort: "low" | "medium" | "high";
  maksRund: number;
  maksTokenow: number;
  opisPracy: Record<string, string>;
  wykonaj: (nazwa: string, wejscie: unknown) => Promise<{ tresc: string; blad?: boolean }>;
  wyslij: (z: Zdarzenie) => void;
  sygnal?: AbortSignal;
}

/** Model odpowiada i używa narzędzi, aż skończy. Tekst płynie na bieżąco przez `wyslij`. */
export async function petla(p: Petla): Promise<{ tekst: string; zuzycie: Zuzycie }> {
  const messages = [...p.messages];
  const zuzycie: Zuzycie = { model: p.model, wejscie: 0, wyjscie: 0, zapis: 0, odczyt: 0 };
  let tekst = "";
  const dopisz = (v: string) => {
    tekst += v;
    p.wyslij({ t: "tekst", v });
  };

  for (let runda = 0; runda < p.maksRund; runda++) {
    p.wyslij({ t: "stan", v: runda ? "Układam odpowiedź…" : "Analizuję…" });
    let nowyBlok = tekst.length > 0;
    const strumien = p.klient.messages.stream(
      {
        model: p.model,
        max_tokens: p.maksTokenow,
        system: p.system,
        messages,
        tools: p.tools,
        // w ostatniej rundzie agent musi już odpowiedzieć
        tool_choice: { type: runda === p.maksRund - 1 ? "none" : "auto" },
        output_config: { effort: p.effort },
      },
      { signal: p.sygnal }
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
      p.wyslij({ t: "stan", v: p.opisPracy[b.name] ?? "Pracuję…" });
      let r: { tresc: string; blad?: boolean };
      try {
        r = await p.wykonaj(b.name, b.input);
      } catch (e) {
        console.error("Narzędzie agenta:", b.name, e);
        r = { tresc: "Narzędzie zawiodło.", blad: true };
      }
      wyniki.push({ type: "tool_result", tool_use_id: b.id, content: r.tresc, ...(r.blad ? { is_error: true } : {}) });
    }
    messages.push({ role: "user", content: wyniki });
  }
  return { tekst: tekst.trim(), zuzycie };
}
