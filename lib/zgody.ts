import type { TypZgody } from "@/lib/types";

// Treść zgód – wersja zapisywana razem ze zgodą. Po zmianie treści podnieś wersję tej zgody.
// Wersję zgody „ai” sprawdza też baza (funkcja ma_zgode_ai) – zmieniaj ją razem z migracją.
// Ostateczne brzmienie warto skonsultować ze specjalistą od RODO.
const WERSJE: Record<TypZgody, string> = { terms: "1", privacy: "1", health_data: "1", cycle_phase: "1", ai: "3" };
export const wersjaZgody = (typ: TypZgody): string => WERSJE[typ];

/** Zgoda liczy się tylko na obecną treść. */
export const zgodaWazna = (z: { type: TypZgody; granted: boolean; document_version: string }): boolean => z.granted && z.document_version === WERSJE[z.type];

export const ZGODY: Record<TypZgody, { tytul: string; tresc: string; wymagana: (rola: string) => boolean }> = {
  terms: {
    tytul: "Regulamin",
    tresc: "Akceptuję regulamin korzystania z aplikacji.",
    wymagana: () => true,
  },
  privacy: {
    tytul: "Polityka prywatności",
    tresc: "Zapoznałem/-am się z polityką prywatności.",
    wymagana: () => true,
  },
  health_data: {
    tytul: "Dane o zdrowiu",
    tresc:
      "Wyrażam wyraźną zgodę na przetwarzanie moich danych o zdrowiu (m.in. tętno, HRV, sen, samopoczucie, wyniki badań) w celu planowania i analizy treningu. Zgodę mogę wycofać w każdej chwili w zakładce Konto.",
    wymagana: (rola) => rola === "athlete",
  },
  cycle_phase: {
    tytul: "Faza cyklu (opcjonalnie)",
    tresc:
      "Wyrażam zgodę na przetwarzanie informacji o fazie cyklu menstruacyjnego, aby trener mógł uwzględnić ją w planie. Zgoda jest dobrowolna i mogę ją wycofać w każdej chwili.",
    wymagana: () => false,
  },
  ai: {
    tytul: "Analiza z pomocą AI (opcjonalnie)",
    tresc:
      "Wyrażam zgodę, aby moje dane treningowe i dane o zdrowiu (m.in. tętno, HRV, sen, wyniki badań, moje komentarze i notatki) były analizowane z pomocą modelu AI Claude firmy Anthropic: przez trenera oraz w asystencie, który odpowiada na moje pytania. Trener widzi moje rozmowy z asystentem. Dane są wysyłane bez imienia i nazwiska oraz bez fazy cyklu, ale mogą być przetwarzane i czasowo przechowywane poza Unią Europejską, m.in. w USA, gdzie ochrona danych może być słabsza niż w UE. AI tylko podpowiada, o planie decyduje trener. Zgoda jest dobrowolna, jej brak nie wpływa na współpracę i mogę ją wycofać w każdej chwili w zakładce Konto.",
    wymagana: () => false,
  },
};

export function zgodyDlaRoli(rola: string): TypZgody[] {
  return rola === "athlete" ? ["terms", "privacy", "health_data", "cycle_phase", "ai"] : ["terms", "privacy"];
}
