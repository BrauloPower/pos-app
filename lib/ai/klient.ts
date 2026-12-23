import "server-only";
import { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";
import Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/admin";

export async function kluczBedrock(): Promise<string | null> {
  const { data } = await createAdminClient().rpc("sekret_aplikacji", { p_nazwa: "bedrock_api_key" });
  return (data as string | null) || null;
}

/** Endpoint bedrock-runtime wybranego regionu UE; klucz podajemy jawnie, bez szukania poświadczeń AWS w środowisku. */
export function klientBedrock(klucz: string, region: string): AnthropicBedrock {
  return new AnthropicBedrock({ apiKey: klucz, awsRegion: region, maxRetries: 2, timeout: 240_000 });
}

/** Błąd usługi po ludzku. Szczegóły zostają w logach serwera. */
export function opisBledu(e: unknown): string {
  if (e instanceof Anthropic.APIUserAbortError) return "Przerwano.";
  if (e instanceof Anthropic.APIConnectionTimeoutError) return "Model nie odpowiedział na czas. Spróbuj ponownie.";
  if (e instanceof Anthropic.APIConnectionError) return "Nie ma połączenia z Amazon Bedrock. Spróbuj za chwilę.";
  if (e instanceof Anthropic.APIError) {
    console.error("Bedrock:", e.status, e.message.slice(0, 500));
    if (e.status === 401 || e.status === 403) return "Amazon Bedrock odrzucił klucz albo konto nie ma dostępu do tego modelu. Sprawdź połączenie w zakładce Agent AI.";
    if (e.status === 404) return "Ten model nie jest dostępny w wybranym regionie. Zmień region lub model w zakładce Agent AI.";
    if (e.status === 429) return "Za dużo zapytań naraz albo wyczerpany limit konta AWS. Odczekaj chwilę.";
    if (e.status === 400) return "Amazon Bedrock nie przyjął zapytania. Najczęstszy powód: model nie jest włączony na koncie AWS.";
    return "Usługa AI ma chwilowy problem. Spróbuj ponownie.";
  }
  console.error("Agent AI:", e);
  return "Nie udało się uzyskać odpowiedzi. Spróbuj ponownie.";
}
