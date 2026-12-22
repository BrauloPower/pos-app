import "server-only";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { rodzajSportu } from "@/lib/format-sport";
import { intervalsSkonfigurowane, klientIntervals } from "@/lib/intervals/client";
import type { Progi, ProgiSportow } from "./progi";

export const TAG_PROGOW = "progi-sportow";

const SPORTY = [
  ["rower", "Ride"],
  ["bieg", "Run"],
  ["plywanie", "Swim"],
] as const;

type Ustawienia = { types?: unknown; ftp?: unknown; lthr?: unknown; threshold_pace?: unknown };

export function progiZUstawien(lista: unknown): ProgiSportow {
  const w: ProgiSportow = {};
  if (!Array.isArray(lista)) return w;
  const n = (x: unknown, min: number, max: number) => (typeof x === "number" && x >= min && x <= max ? x : null);
  for (const [klucz, typ] of SPORTY) {
    const u = (lista as Ustawienia[]).find((x) => Array.isArray(x?.types) && x.types.includes(typ));
    // tempo progowe w m/s; wartości spoza zakresu ludzkich prędkości pomijamy
    if (u) w[klucz] = { ftp: n(u.ftp, 40, 700), lthr: n(u.lthr, 80, 230), tempo: n(u.threshold_pace, 0.3, 8) };
  }
  return w;
}

/** Progi z ustawień zawodnika w intervals.icu (pamiętane 10 min). Błędy nie trafiają do pamięci. */
const zIntervals = unstable_cache(
  async (iid: string): Promise<ProgiSportow> => {
    let zegar: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<never>((_, odrzuc) => {
      zegar = setTimeout(() => odrzuc(new Error("intervals.icu nie odpowiada")), 4000);
    });
    try {
      return progiZUstawien(await Promise.race([klientIntervals().get(`/athlete/${encodeURIComponent(iid)}/sport-settings`), limit]));
    } finally {
      clearTimeout(zegar);
    }
  },
  ["progi-sportow"],
  { revalidate: 600, tags: [TAG_PROGOW] }
);

/** Progi zawodnika: ustawienia intervals.icu, a gdy ich brak – FTP i LTHR z ostatnich treningów w danym sporcie. */
export async function progiZawodnika(supabase: SupabaseClient, athleteId: string): Promise<ProgiSportow> {
  const [{ data: profil }, { data: akt }] = await Promise.all([
    supabase.from("athlete_profiles").select("intervals_athlete_id").eq("athlete_id", athleteId).maybeSingle(),
    supabase
      .from("activities")
      .select("sport, ftp, lthr")
      .eq("athlete_id", athleteId)
      .or("ftp.not.is.null,lthr.not.is.null")
      .order("day", { ascending: false })
      .limit(100),
  ]);
  const iid = profil?.intervals_athlete_id as string | null | undefined;
  let ust: ProgiSportow = {};
  if (iid && intervalsSkonfigurowane()) {
    try {
      ust = await zIntervals(iid);
    } catch {
      // zostają progi z treningów
    }
  }
  const wynik: ProgiSportow = {};
  for (const [klucz] of SPORTY) {
    const a = (akt ?? []).filter((x) => rodzajSportu(x.sport as string) === klucz);
    const ostatni = (p: "ftp" | "lthr") => (a.find((x) => x[p] !== null)?.[p] as number | undefined) ?? null;
    const u: Progi = ust[klucz] ?? {};
    wynik[klucz] = { ftp: u.ftp ?? ostatni("ftp"), lthr: u.lthr ?? ostatni("lthr"), tempo: u.tempo ?? null };
  }
  return wynik;
}
