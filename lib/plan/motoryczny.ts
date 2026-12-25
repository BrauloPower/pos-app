import type { UwagiSesji } from "@/lib/silownia/ocena";

/** Rodzaje treningów, które planuje trener motoryczny (kody jak w SPORTY). */
export const SPORTY_MOTORYCZNE = ["WeightTraining", "Yoga", "Other"] as const;

/** Alerty ze szczegółami treningów – nigdy dla trenera motorycznego. */
export const ALERTY_SZCZEGOLOWE = ["interval_realization", "plan_deviation", "workout_metric_dev", "rpe"];

export interface TreningMotoryczny {
  id: string;
  day: string;
  sport: string;
  name: string;
  description: string | null;
  steps: unknown;
  exercises: unknown;
  program: string | null; // sesja z programu siłowego (id programu)
  duration_secs: number | null;
  tss_est: number | null;
  wysylka: "niewysłany" | "wysłany" | "zmieniony";
  wykonanie: { czas: number | null; tss: number | null; silownia?: { serie: number; zPlanu: number | null; nagranie: boolean; uwagi?: UwagiSesji } | null } | "pominięty" | null;
}
