import type { Cwiczenie } from "@/lib/plan/cwiczenia";
import type { Element } from "@/lib/plan/kroki";

export type Tryb = "analiza" | "trening";

/** Trening zaproponowany przez agenta – gotowy do otwarcia w edytorze. */
export interface PropozycjaTreningu {
  name: string;
  sport: string;
  description: string;
  steps: Element[];
  exercises: Cwiczenie[];
  duration_secs: number | null;
  tss_est: number | null;
  day: string | null;
  uzasadnienie: string;
  zrodla: string[];
}

export interface WpisPamieci {
  id: string;
  athlete_id: string | null;
  category: string;
  content: string;
  status: "aktywna" | "propozycja" | "odrzucona";
  origin: "trener" | "agent";
  basis: string | null;
  dla_zawodnika?: boolean; // asystent może o tym mówić zawodnikom
}

export interface Dodatki {
  treningi?: PropozycjaTreningu[];
  pamiec?: WpisPamieci[];
  wiadomosci?: string[]; // szkice zawodnika do trenera (asystent)
}

export interface WiadomoscAI {
  id: number | string;
  role: "user" | "assistant";
  content: string;
  extra: Dodatki;
  created_at?: string;
}

/** Zdarzenia strumienia odpowiedzi (jeden JSON w wierszu). */
export type Zdarzenie =
  | { t: "tekst"; v: string }
  | { t: "stan"; v: string }
  | { t: "trening"; v: PropozycjaTreningu }
  | { t: "pamiec"; v: WpisPamieci }
  | { t: "wiadomosc"; v: string }
  | { t: "blad"; v: string }
  | { t: "koniec" };

export const KATEGORIE_PAMIECI = ["Metodyka", "Rozgrzewka", "Reakcja na trening", "Regeneracja i sen", "Preferencje", "Zdrowie i urazy", "Logistyka", "Inne"] as const;
