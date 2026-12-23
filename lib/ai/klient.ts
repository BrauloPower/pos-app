import "server-only";
import { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";
import Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Dostawca } from "./ustawienia";
import { NAZWA_ASYSTENTA } from "@/lib/moduly";

export const SEKRET: Record<Dostawca, string> = { anthropic: "anthropic_api_key", bedrock: "bedrock_api_key" };

export async function kluczAI(dostawca: Dostawca): Promise<string | null> {
  const { data } = await createAdminClient().rpc("sekret_aplikacji", { p_nazwa: SEKRET[dostawca] });
  return (data as string | null) || null;
}

export type KlientAI = Pick<Anthropic, "messages"> | Pick<AnthropicBedrock, "messages">;

/** Klucz podajemy jawnie, bez szukania poświadczeń w środowisku. Bedrock: endpoint bedrock-runtime wybranego regionu UE. */
export function klientAI(dostawca: Dostawca, klucz: string, region: string): KlientAI {
  const opcje = { apiKey: klucz, maxRetries: 2, timeout: 240_000 };
  return dostawca === "bedrock" ? new AnthropicBedrock({ ...opcje, awsRegion: region }) : new Anthropic(opcje);
}

/** Błąd usługi po ludzku. Szczegóły zostają w logach serwera. */
export function opisBledu(e: unknown, dostawca: Dostawca): string {
  const bedrock = dostawca === "bedrock";
  const nazwa = bedrock ? "Amazon Bedrock" : "Anthropic";
  if (e instanceof Anthropic.APIUserAbortError) return "Przerwano.";
  if (e instanceof Anthropic.APIConnectionTimeoutError) return "Model nie odpowiedział na czas. Spróbuj ponownie.";
  if (e instanceof Anthropic.APIConnectionError) return `Nie ma połączenia z ${nazwa}. Spróbuj za chwilę.`;
  if (e instanceof Anthropic.APIError) {
    console.error(`${nazwa}:`, e.status, e.message.slice(0, 500));
    if (!bedrock && /credit balance/i.test(e.message)) return "Na koncie Anthropic skończyły się środki. Doładuj je w Claude Console › Billing.";
    if (e.status === 401 || e.status === 403) return `${nazwa} odrzucił klucz albo konto nie ma dostępu do tego modelu. Sprawdź połączenie w zakładce ${NAZWA_ASYSTENTA}.`;
    if (e.status === 404) return bedrock ? `Ten model nie jest dostępny w wybranym regionie. Zmień region lub model w zakładce ${NAZWA_ASYSTENTA}.` : `Ten model nie jest dostępny dla Twojego klucza. Wybierz inny w zakładce ${NAZWA_ASYSTENTA}.`;
    if (e.status === 429) return "Za dużo zapytań naraz albo wyczerpany limit konta. Odczekaj chwilę.";
    if (e.status === 400) return bedrock ? "Amazon Bedrock nie przyjął zapytania. Najczęstszy powód: model nie jest włączony na koncie AWS." : "Anthropic nie przyjął zapytania. Spróbuj zapytać inaczej albo zacznij nowy temat.";
    return "Usługa AI ma chwilowy problem. Spróbuj ponownie.";
  }
  console.error("Agent AI:", e);
  return "Nie udało się uzyskać odpowiedzi. Spróbuj ponownie.";
}
