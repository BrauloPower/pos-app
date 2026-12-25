export type Rola = "head_coach" | "sc_coach" | "athlete";
export type TypZgody = "terms" | "privacy" | "health_data" | "cycle_phase" | "ai";

export interface Profil {
  id: string;
  role: Rola;
  email: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  avatar_path: string | null;
  onboarded_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface ProfilZawodnika {
  athlete_id: string;
  sports: string[];
  birth_date: string | null;
  sex: "K" | "M" | null;
  city: string | null;
  goals: string | null;
  intervals_athlete_id: string | null;
}

export interface DaneFirmy {
  name: string;
  short_name: string;
  app_description: string;
  logo_url: string;
  legal_name: string;
  nip: string;
  address: string;
  email: string;
  phone: string;
  bank_account: string;
  terms_url: string;
  privacy_url: string;
  intervals_coach_id?: string;
  weekly_note_tags?: string[];
  file_categories?: string[];
  platnosci?: UstawieniaPlatnosci;
  ai?: UstawieniaAI;
  silownia?: UstawieniaSilowni;
}

/** Podpowiedź ciężaru w treningu siłowym. */
export interface UstawieniaSilowni {
  krok_gorna?: number; // kg
  krok_dolna?: number; // kg
  zapas?: number; // powtórzenia w zapasie przy pierwszym doborze ciężaru
}

/** Agent AI: połączenie z Claude (klucz jest w Supabase Vault). */
export interface UstawieniaAI {
  polaczony?: boolean;
  dostawca?: string; // anthropic | bedrock
  region?: string; // tylko bedrock
  model?: string;
  model_zawodnika?: string; // asystent zawodników
  limit_zawodnika?: number; // pytań na dzień
}

/** Ustawienia płatności (bez sekretów – te są w Supabase Vault). */
export interface UstawieniaPlatnosci {
  dni_na_zaplate?: number; // termin od 1. dnia miesiąca (0 = płatne 1.)
  dni_na_zaplate_1na1?: number; // trening 1/1: termin od dnia treningu (domyślnie 7)
  fakturowo_url?: string; // adres API z konta Fakturowo (domyślnie https://www.fakturowo.pl/api)
  fakturowo_rodzaj?: number; // 0 = Faktura VAT, 6 = Rachunek, 12 = Faktura uproszczona…
  fakturowo_vat?: string; // 23, 8, zw, np…
  stripe_webhook_url?: string; // zarejestrowany adres webhooka (informacyjnie)
}

export type WidocznoscModulu = { trener: boolean; zawodnik: boolean };

export interface UstawieniaAplikacji {
  company: DaneFirmy;
  modules: Record<string, WidocznoscModulu>;
}

export interface AktualnaZgoda {
  user_id: string;
  type: TypZgody;
  granted: boolean;
  document_version: string;
  created_at: string;
}
