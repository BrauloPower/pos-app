import type { TypZgody } from "@/lib/types";

// Treść zgód – wersja zapisywana razem ze zgodą. Po zmianie treści podnieś WERSJA_ZGOD.
// Ostateczne brzmienie warto skonsultować ze specjalistą od RODO.
export const WERSJA_ZGOD = "1";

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
      "Wyrażam zgodę, aby trener analizował moje dane treningowe i dane o zdrowiu (m.in. tętno, HRV, sen, wyniki badań, moje komentarze i notatki) z pomocą modelu AI Claude działającego w usłudze Amazon Bedrock w regionach Unii Europejskiej. Wysyłane są bez imienia i nazwiska oraz bez fazy cyklu. AI tylko podpowiada, o planie decyduje trener. Zgoda jest dobrowolna, jej brak nie wpływa na współpracę i mogę ją wycofać w każdej chwili w zakładce Konto.",
    wymagana: () => false,
  },
};

export function zgodyDlaRoli(rola: string): TypZgody[] {
  return rola === "athlete" ? ["terms", "privacy", "health_data", "cycle_phase", "ai"] : ["terms", "privacy"];
}
