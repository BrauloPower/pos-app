import type { UstawieniaAI } from "@/lib/types";

// Agent działa na Claude przez Amazon Bedrock. Dane zawodników to dane o zdrowiu, więc dopuszczamy
// tylko regiony w UE i modele z profilem „eu.” (przetwarzanie nie wychodzi poza regiony UE).

export const REGIONY = [
  { kod: "eu-central-1", nazwa: "Frankfurt" },
  { kod: "eu-west-1", nazwa: "Irlandia" },
  { kod: "eu-west-3", nazwa: "Paryż" },
  { kod: "eu-north-1", nazwa: "Sztokholm" },
  { kod: "eu-south-1", nazwa: "Mediolan" },
  { kod: "eu-south-2", nazwa: "Hiszpania" },
] as const;

/** Ceny w USD za milion tokenów (cennik Anthropic + 10% za przetwarzanie w regionie) – tylko do szacunku kosztu. */
export const MODELE = [
  { id: "eu.anthropic.claude-opus-5-5", nazwa: "Claude Opus 5.5 – najlepsze odpowiedzi", wejscie: 4.4, wyjscie: 22, zapis: 5.5, odczyt: 0.22 },
  { id: "eu.anthropic.claude-sonnet-5-5", nazwa: "Claude Sonnet 5.5 – szybszy, dwa razy tańszy", wejscie: 2.2, wyjscie: 11, zapis: 2.75, odczyt: 0.11 },
] as const;

export const MODEL_DOMYSLNY = MODELE[0].id;
export const REGION_DOMYSLNY = "eu-central-1";

export const poprawnyRegion = (r: unknown): r is string => REGIONY.some((x) => x.kod === r);
export const poprawnyModel = (m: unknown): m is string => MODELE.some((x) => x.id === m);

export function ustawieniaAI(u: UstawieniaAI | null | undefined): { polaczony: boolean; region: string; model: string } {
  return {
    polaczony: u?.polaczony === true,
    region: poprawnyRegion(u?.region) ? u.region : REGION_DOMYSLNY,
    model: poprawnyModel(u?.model) ? u.model : MODEL_DOMYSLNY,
  };
}

export interface Zuzycie {
  model: string;
  wejscie: number;
  wyjscie: number;
  zapis: number;
  odczyt: number;
}

export function kosztUsd(z: Partial<Zuzycie> | null | undefined): number {
  const c = MODELE.find((m) => m.id === z?.model);
  if (!z || !c) return 0;
  return ((z.wejscie ?? 0) * c.wejscie + (z.wyjscie ?? 0) * c.wyjscie + (z.zapis ?? 0) * c.zapis + (z.odczyt ?? 0) * c.odczyt) / 1e6;
}
