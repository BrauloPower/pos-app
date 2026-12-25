import type { TypZgody } from "@/lib/types";

// Treść zgód – wersja zapisywana razem ze zgodą. Po zmianie treści podnieś wersję tej zgody.
// Wersję zgody „ai” sprawdza też baza (funkcja ma_zgode_ai) – zmieniaj ją razem z migracją.
// Ostateczne brzmienie warto skonsultować ze specjalistą od RODO.
const WERSJE: Record<TypZgody, string> = { terms: "1", privacy: "1", health_data: "2", cycle_phase: "1", ai: "5" };
export const wersjaZgody = (typ: TypZgody): string => WERSJE[typ];

/** Zgoda liczy się tylko na obecną treść. */
export const zgodaWazna = (z: { type: TypZgody; granted: boolean; document_version: string }): boolean => z.granted && z.document_version === WERSJE[z.type];

export const ZGODY: Record<TypZgody, { tytul: string; korzysci?: string[]; tresc: string; szczegoly?: string; wymagana: (rola: string) => boolean }> = {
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
      "Wyrażam wyraźną zgodę na przetwarzanie moich danych o zdrowiu (m.in. tętno, HRV, sen, samopoczucie, wyniki badań) w celu planowania i analizy treningu. Oceny i uwagi z siłowni (samopoczucie, wysiłek, dolegliwości) widzi też mój trener motoryczny. Zgodę mogę wycofać w każdej chwili w zakładce Konto.",
    wymagana: (rola) => rola === "athlete",
  },
  cycle_phase: {
    tytul: "Faza cyklu (opcjonalnie)",
    tresc:
      "Wyrażam zgodę na przetwarzanie informacji o fazie cyklu menstruacyjnego, aby trener mógł uwzględnić ją w planie. Zgoda jest dobrowolna i mogę ją wycofać w każdej chwili.",
    wymagana: () => false,
  },
  // Treść musi zgadzać się z tym, co robi aplikacja: dane trafiają do Anthropic, także poza UE.
  ai: {
    tytul: "Dołącz asystenta POS",
    korzysci: [
      "Zadajesz proste pytania i od razu znajdujesz swoje treningi i rekordy.",
      "Ty i trener macie lepszą analizę danych fitness.",
      "Łatwiejsza kontrola postępów i czytelniejsze raporty.",
    ],
    tresc:
      "Zgadzam się, aby moje dane treningowe i o zdrowiu (np. tętno, sen, HRV, badania, komentarze) analizowała AI Claude firmy Anthropic, także na serwerach w USA. Dane służą tylko mojemu treningowi w aplikacji POS i są wysyłane bez imienia i nazwiska. Zgoda jest dobrowolna i mogę ją wycofać w każdej chwili.",
    szczegoly:
      "Danych nie sprzedajemy i nie używamy do reklam, a Anthropic nie uczy na nich swoich modeli. Może je czasowo przechowywać poza Unią Europejską, gdzie ochrona danych może być słabsza. Imię i nazwisko usuwamy automatycznie, ale ksywka wpisana w komentarzu może zostać wysłana. Fazy cyklu z aplikacji nie wysyłamy. AI tylko podpowiada, o planie decyduje trener. Twoje pytania są analizowane przez asystenta i trenera, żeby lepiej dopasować treningi. Brak zgody nie wpływa na współpracę. Zgodę wycofasz w zakładce Konto.",
    wymagana: () => false,
  },
};

export function zgodyDlaRoli(rola: string): TypZgody[] {
  return rola === "athlete" ? ["terms", "privacy", "health_data", "cycle_phase", "ai"] : ["terms", "privacy"];
}

/** Zgody przy pierwszym logowaniu. O asystenta AI pytamy osobno, na ekranie startowym zawodnika. */
export const zgodyNaStart = (rola: string): TypZgody[] => zgodyDlaRoli(rola).filter((t) => t !== "ai");
