"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireRole } from "@/lib/auth";
import { BladIntervals, intervalsSkonfigurowane, klientIntervals, type IntervalsClient } from "@/lib/intervals/client";
import { createClient } from "@/lib/supabase/server";
import { TAG_PROGOW } from "@/lib/plan/progi-serwer";
import { bladZmian, czytajUstawienia, polaczUstawienia, SPORTY_PROGOW, znajdzUstawienia, type TypSportu, type UstawieniaSportu, type ZmianyProgow } from "@/lib/plan/strefy";

export type WynikProgow = { ok?: string; blad?: string; sporty?: UstawieniaSportu[] };
const TYLKO_ODCZYT = "Zawodnik dał Ci w intervals.icu tylko odczyt. Poproś o prawo edycji, wtedy zapiszesz progi i wyślesz plan.";

async function idZawodnika(athleteId: string): Promise<string | null> {
  const { data } = await (await createClient()).from("athlete_profiles").select("intervals_athlete_id").eq("athlete_id", athleteId).maybeSingle();
  return (data?.intervals_athlete_id as string | null) ?? null;
}
const sciezka = (iid: string) => `/athlete/${encodeURIComponent(iid)}`;
const tylkoOdczyt = async (k: IntervalsClient, iid: string) => (await k.profil(iid)).icu_permission === "READ";

export async function wczytajProgi(athleteId: string): Promise<{ blad?: string; ostrzezenie?: string; sporty?: UstawieniaSportu[] }> {
  await requireRole("head_coach");
  if (!intervalsSkonfigurowane()) return { blad: "Brak klucza intervals.icu na serwerze." };
  const iid = await idZawodnika(athleteId);
  if (!iid) return { blad: "Zawodnik nie jest połączony z intervals.icu (Ustawienia → intervals.icu)." };
  try {
    const k = klientIntervals();
    const sporty = czytajUstawienia(await k.get(`${sciezka(iid)}/sport-settings`));
    return { sporty, ...((await tylkoOdczyt(k, iid)) ? { ostrzezenie: TYLKO_ODCZYT } : {}) };
  } catch {
    return { blad: "Nie udało się pobrać progów z intervals.icu. Spróbuj ponownie za chwilę." };
  }
}

export async function zapiszProgi(athleteId: string, typ: TypSportu, z: ZmianyProgow): Promise<WynikProgow> {
  await requireRole("head_coach");
  if (!SPORTY_PROGOW.some((s) => s.typ === typ)) return { blad: "Nieznany sport." };
  if (!intervalsSkonfigurowane()) return { blad: "Brak klucza intervals.icu na serwerze." };
  const iid = await idZawodnika(athleteId);
  if (!iid) return { blad: "Zawodnik nie jest połączony z intervals.icu." };
  try {
    const k = klientIntervals();
    if (await tylkoOdczyt(k, iid)) return { blad: TYLKO_ODCZYT };
    // świeże ustawienia tuż przed zapisem, żeby nie cofnąć zmian zrobionych w intervals.icu
    const dane = await k.get(`${sciezka(iid)}/sport-settings`);
    const surowe = znajdzUstawienia(dane, typ);
    const obecne = czytajUstawienia(dane).find((s) => s.typ === typ);
    if (!surowe || !obecne || surowe.id === undefined) return { blad: "Zawodnik nie ma tego sportu w ustawieniach intervals.icu." };
    const blad = bladZmian(z, obecne);
    if (blad) return { blad };
    const { cialo, przeliczTetno } = polaczUstawienia(surowe, z, typ);
    await k.zapytanie("PUT", `${sciezka(iid)}/sport-settings/${encodeURIComponent(String(surowe.id))}`, { recalcHrZones: przeliczTetno }, cialo);

    revalidateTag(TAG_PROGOW);
    revalidatePath("/trener/kalendarz");
    revalidatePath("/zawodnik/plan");
    const sporty = czytajUstawienia(await k.get(`${sciezka(iid)}/sport-settings`));
    const po = sporty.find((s) => s.typ === typ);
    const zgodne = (["ftp", "lthr", "maxHr", "tempo"] as const).every((p) => z[p] === undefined || po?.[p] === Math.round(z[p]!)) && (["moc", "tetno", "strefyTempa"] as const).every((p) => !z[p] || String(po?.[p]) === String(z[p]));
    return zgodne ? { ok: "Zapisano w intervals.icu.", sporty } : { blad: "intervals.icu przyjęło zapis, ale zwraca inne wartości. Sprawdź je poniżej.", sporty };
  } catch (e) {
    if (e instanceof BladIntervals && e.status === 403) return { blad: TYLKO_ODCZYT };
    return { blad: `Nie udało się zapisać w intervals.icu${e instanceof BladIntervals ? ` (błąd ${e.status})` : ""}.` };
  }
}
