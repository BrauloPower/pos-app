// Formatowanie wartości treningowych po polsku.

const nf = (dec: number) => new Intl.NumberFormat("pl-PL", { minimumFractionDigits: dec, maximumFractionDigits: dec });

export function liczbaPL(x: number | null | undefined, dec = 0): string {
  return x === null || x === undefined || !Number.isFinite(x) ? "—" : nf(dec).format(x);
}

export function czas(sek: number | null | undefined): string {
  if (!sek || !Number.isFinite(sek)) return "—";
  const h = Math.floor(sek / 3600);
  const m = Math.floor((sek % 3600) / 60);
  const s = Math.round(sek % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

export function czasGodz(sek: number | null | undefined): string {
  if (!sek || !Number.isFinite(sek)) return "—";
  const min = Math.round(sek / 60); // najpierw minuty, żeby 59 min 50 s nie dało „0:60”
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} h`;
}

export function dystans(m: number | null | undefined, plywanie = false): string {
  if (!m) return "—";
  return plywanie ? `${liczbaPL(m)} m` : `${liczbaPL(m / 1000, m >= 100000 ? 0 : 1)} km`;
}

function mmss(sek: number): string {
  const m = Math.floor(sek / 60);
  const s = Math.round(sek % 60);
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, "0")}`;
}

/** Tempo z prędkości (m/s): bieg min/km, pływanie min/100 m. */
export function tempo(mps: number | null | undefined, plywanie = false): string {
  if (!mps || mps <= 0) return "—";
  return plywanie ? `${mmss(100 / mps)} /100 m` : `${mmss(1000 / mps)} /km`;
}

export function predkosc(mps: number | null | undefined): string {
  return !mps ? "—" : `${liczbaPL(mps * 3.6, 1)} km/h`;
}

export type RodzajSportu = "rower" | "bieg" | "plywanie" | "silownia" | "inne";

export function rodzajSportu(sport: string | null | undefined): RodzajSportu {
  const s = (sport ?? "").toLowerCase();
  if (s.includes("swim")) return "plywanie";
  if (s.includes("run") || s.includes("walk") || s.includes("hike")) return "bieg";
  if (s.includes("ride") || s.includes("bike") || s.includes("cycl")) return "rower";
  if (s.includes("weight") || s.includes("strength") || s.includes("workout")) return "silownia";
  return "inne";
}

/** Kolory sportów: poza zielonym, pomarańczowym i czerwonym, które oznaczają wykonanie planu. */
export const KOLOR_SPORTU: Record<RodzajSportu, string> = { rower: "#1E9BFF", bieg: "#F04FA8", plywanie: "#14C8C4", silownia: "#9B6BFF", inne: "#F5C518" };

export const NAZWA_SPORTU: Record<RodzajSportu, string> = {
  rower: "Rower",
  bieg: "Bieg",
  plywanie: "Pływanie",
  silownia: "Siłownia",
  inne: "Inne",
};

/** Tempo albo prędkość – zależnie od sportu. */
export function tempoLubPredkosc(mps: number | null | undefined, sport: string | null | undefined): string {
  const r = rodzajSportu(sport);
  if (r === "plywanie") return tempo(mps, true);
  if (r === "bieg") return tempo(mps);
  return predkosc(mps);
}

export function procent(x: number | null | undefined, dec = 0): string {
  return x === null || x === undefined || !Number.isFinite(x) ? "—" : `${liczbaPL(x, dec)}%`;
}

/** Samopoczucie po treningu z intervals.icu: 1 = najlepiej, 5 = najgorzej (odwrotnie niż w notatce tygodniowej). */
export const ODCZUCIA = ["", "bardzo dobrze", "dobrze", "normalnie", "słabo", "bardzo słabo"];

/** Kolor realizacji: ≥ 90% dobrze, niżej – ostrzeżenie. */
export function kolorRealizacji(pct: number | null | undefined): string {
  if (pct === null || pct === undefined) return "#6F8AA0";
  return pct >= 90 ? "#17B7EC" : "#F08A2C";
}

export const SKALA_WELLNESS: Record<string, string[]> = {
  sleep_quality: ["", "świetnie", "dobrze", "średnio", "słabo"],
  fatigue: ["", "niskie", "średnie", "duże", "bardzo duże"],
  soreness: ["", "niska", "średnia", "duża", "bardzo duża"],
  stress: ["", "niski", "średni", "duży", "bardzo duży"],
  mood: ["", "świetny", "dobry", "średni", "słaby"],
  motivation: ["", "bardzo duża", "duża", "średnia", "niska"],
};

export const FAZA_CYKLU: Record<string, string> = {
  PERIOD: "menstruacja",
  FOLLICULAR: "folikularna",
  OVULATING: "owulacja",
  LUTEAL: "lutealna",
  NONE: "—",
};
