// Katalog modułów aplikacji. Czy moduł jest widoczny – decyduje trener w Ustawieniach (tabela app_settings).
export const MODULY = [
  { klucz: "raporty", nazwa: "Raporty treningów", opis: "Raport pojedynczego treningu i tygodnia" },
  { klucz: "wellness", nazwa: "Wellness", opis: "HRV, sen, zmęczenie, samopoczucie" },
  { klucz: "krzywa_mocy", nazwa: "Krzywa mocy", opis: "Najlepsze moce w czasie" },
  { klucz: "kalendarz_zawodow", nazwa: "Kalendarz zawodów", opis: "Starty z priorytetem A/B/C" },
  { klucz: "badania", nazwa: "Badania i pliki", opis: "Wyniki badań, testy, dokumenty" },
  { klucz: "trening_silowy", nazwa: "Trening siłowy", opis: "Programy siłowe, biblioteka ćwiczeń, rozgrzewki i maksima zawodników" },
  { klucz: "czat", nazwa: "Czat", opis: "Rozmowy 1:1 i grupowe" },
  { klucz: "grupy", nazwa: "Grupy i zajęcia", opis: "Grupy treningowe, zapisy, frekwencja" },
  { klucz: "zalecenia_ai", nazwa: "Zalecenia AI", opis: "Podpowiedzi asystenta do planu" },
  { klucz: "asystent", nazwa: "Asystent zawodnika (AI)", opis: "Pytania zawodników o własne treningi i plan" },
  { klucz: "platnosci", nazwa: "Płatności i pakiet", opis: "Pakiet, faktury, zaległości" },
  { klucz: "oferty", nazwa: "Oferty", opis: "Wyjazdy, sklep, usługi" },
] as const;

export type KluczModulu = (typeof MODULY)[number]["klucz"];

export const DYSCYPLINY = [
  { klucz: "kolarstwo", nazwa: "Kolarstwo" },
  { klucz: "bieg", nazwa: "Bieg" },
  { klucz: "triathlon", nazwa: "Triathlon" },
  { klucz: "plywanie", nazwa: "Pływanie" },
] as const;

export const NAZWY_ROL = {
  head_coach: "Trener główny",
  sc_coach: "Trener motoryczny",
  athlete: "Zawodnik",
} as const;

/** Nazwa, którą widzi zawodnik; ta sama co w treści zgody. */
export const NAZWA_ASYSTENTA = "Asystent POS";
