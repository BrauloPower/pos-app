import { dataPL, dodajDni, dzisiaj } from "@/lib/daty";
import { liczbaPL, NAZWA_SPORTU, rodzajSportu } from "@/lib/format-sport";
import { DNI_OKIENKA, doOceny, ocenaZ } from "@/lib/ocena";
import { brakujacyTss } from "@/lib/plan/obciazenie";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { wykonaniaSilowe } from "@/lib/silownia/wyniki-serwer";
import { createClient } from "@/lib/supabase/server";
import { OkienkoPoTreningu } from "./OcenaTreningu";

/** Po treningu powyżej progu TSS (Ustawienia → Alerty) prosi zawodnika o ocenę – do zapisu lub przez kilka dni. */
export async function PoTreningu({ athleteId }: { athleteId: string }) {
  const supabase = await createClient();
  const dzis = dzisiaj();
  const od = dodajDni(dzis, -DNI_OKIENKA);
  const [{ data: regula }, { data: zgoda }, { data: akt }, { data: well }] = await Promise.all([
    supabase.from("alert_rules").select("threshold, enabled").eq("key", "feedback_prompt").maybeSingle(),
    supabase.from("current_consents").select("granted").eq("user_id", athleteId).eq("type", "health_data").maybeSingle(),
    supabase.from("activities").select("id, day, start_local, name, sport, training_load, activity_feedback(activity_id)").eq("athlete_id", athleteId).gte("day", od),
    supabase.from("wellness").select("day, atl").eq("athlete_id", athleteId).gte("day", dodajDni(od, -1)),
  ]);
  if (!regula?.enabled || regula.threshold === null || !zgoda?.granted || !akt?.length) return null;
  // Treningi ze Stravy nie mają TSS – odtwarzamy go z ATL
  const brak = brakujacyTss(
    akt.map((a) => ({ id: a.id as string, day: a.day as string, tss: a.training_load as number | null })),
    (well ?? []).map((w) => ({ day: w.day as string, atl: w.atl as number | null })),
    dzis
  );
  const treningi = akt.map((a) => ({ ...a, id: a.id as string, start: String(a.start_local ?? a.day), tss: (a.training_load as number | null) ?? brak.treningi.get(a.id as string) ?? null }));
  const ocenione = new Set(akt.filter((a) => ocenaZ(a)).map((a) => a.id as string));
  let t = doOceny(treningi, ocenione, Number(regula.threshold));
  if (t && modulWidoczny(await getAppSettings(), "trening_silowy", "zawodnik")) {
    // o siłownię z programu pytamy na ekranie treningu, więc nie drugi raz tutaj
    for (const s of (await wykonaniaSilowe(supabase, { zawodnik: athleteId, od: dodajDni(od, -6), do: dodajDni(dzis, 6) })).values()) if (s.nagranie) ocenione.add(s.nagranie);
    t = doOceny(treningi, ocenione, Number(regula.threshold));
  }
  if (!t) return null;
  return (
    <OkienkoPoTreningu
      key={t.id}
      id={t.id}
      nazwa={(t.name as string | null) ?? NAZWA_SPORTU[rodzajSportu(t.sport as string | null)]}
      opis={`${dataPL(t.day as string, { weekday: "short", day: "numeric", month: "short" })} · TSS ${liczbaPL(t.tss)}`}
    />
  );
}
