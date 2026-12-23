import type { UstawieniaAI } from "@/lib/types";

// Agent działa na Claude: bezpośrednio przez API Anthropic (dane mogą być przetwarzane poza UE)
// albo przez Amazon Bedrock – tam dopuszczamy tylko regiony w UE i modele z profilem „eu.”.

export const DOSTAWCY = [
  { kod: "anthropic", nazwa: "Anthropic (Claude API)" },
  { kod: "bedrock", nazwa: "Amazon Bedrock (tylko UE)" },
] as const;
export type Dostawca = (typeof DOSTAWCY)[number]["kod"];

export const REGIONY = [
  { kod: "eu-central-1", nazwa: "Frankfurt" },
  { kod: "eu-west-1", nazwa: "Irlandia" },
  { kod: "eu-west-3", nazwa: "Paryż" },
  { kod: "eu-north-1", nazwa: "Sztokholm" },
  { kod: "eu-south-1", nazwa: "Mediolan" },
  { kod: "eu-south-2", nazwa: "Hiszpania" },
] as const;

/** Ceny w USD za milion tokenów – tylko do szacunku kosztu (Bedrock: cennik Anthropic + 10% za region). Pierwszy model dostawcy jest domyślny. */
export const MODELE: readonly { id: string; dostawca: Dostawca; nazwa: string; wejscie: number; wyjscie: number; zapis: number; odczyt: number }[] = [
  { id: "claude-sonnet-5-6", dostawca: "anthropic", nazwa: "Claude Sonnet 5.6 – dobra jakość, rozsądna cena", wejscie: 2, wyjscie: 10, zapis: 2.5, odczyt: 0.1 },
  { id: "claude-opus-5-6", dostawca: "anthropic", nazwa: "Claude Opus 5.6 – najlepsze odpowiedzi, dwa razy droższy", wejscie: 4, wyjscie: 20, zapis: 5, odczyt: 0.2 },
  { id: "claude-haiku-5-5", dostawca: "anthropic", nazwa: "Claude Haiku 5.5 – najtańszy, do prostych pytań", wejscie: 0.1, wyjscie: 0.5, zapis: 0.125, odczyt: 0.01 },
  { id: "eu.anthropic.claude-sonnet-5-5", dostawca: "bedrock", nazwa: "Claude Sonnet 5.5 – dobra jakość, rozsądna cena", wejscie: 2.2, wyjscie: 11, zapis: 2.75, odczyt: 0.11 },
  { id: "eu.anthropic.claude-opus-5-5", dostawca: "bedrock", nazwa: "Claude Opus 5.5 – najlepsze odpowiedzi, dwa razy droższy", wejscie: 4.4, wyjscie: 22, zapis: 5.5, odczyt: 0.22 },
];

export const REGION_DOMYSLNY = "eu-central-1";
export const modelDomyslny = (d: Dostawca): string => MODELE.find((m) => m.dostawca === d)!.id;

/** Zawodnicy pytają o proste rzeczy, więc domyślnie najtańszy model dostawcy. */
export const modelDomyslnyZawodnika = (d: Dostawca): string => MODELE.filter((m) => m.dostawca === d).reduce((a, b) => (b.wyjscie < a.wyjscie ? b : a)).id;
export const LIMIT_DOMYSLNY = 20;
export const poprawnyLimit = (x: unknown): number => {
  const n = Math.round(Number(x));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 200) : LIMIT_DOMYSLNY;
};

export const poprawnyDostawca = (d: unknown): d is Dostawca => DOSTAWCY.some((x) => x.kod === d);
export const poprawnyRegion = (r: unknown): r is string => REGIONY.some((x) => x.kod === r);
export const poprawnyModel = (m: unknown, d: Dostawca): m is string => MODELE.some((x) => x.id === m && x.dostawca === d);

export interface PolaczenieAI {
  polaczony: boolean;
  dostawca: Dostawca;
  region: string;
  model: string;
  modelZawodnika: string;
  limitZawodnika: number;
}

export function ustawieniaAI(u: UstawieniaAI | null | undefined): PolaczenieAI {
  const dostawca = poprawnyDostawca(u?.dostawca) ? u.dostawca : "anthropic";
  return {
    polaczony: u?.polaczony === true,
    dostawca,
    region: poprawnyRegion(u?.region) ? u.region : REGION_DOMYSLNY,
    model: poprawnyModel(u?.model, dostawca) ? u.model : modelDomyslny(dostawca),
    modelZawodnika: poprawnyModel(u?.model_zawodnika, dostawca) ? u.model_zawodnika : modelDomyslnyZawodnika(dostawca),
    limitZawodnika: poprawnyLimit(u?.limit_zawodnika),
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
