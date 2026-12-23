import { cookies } from "next/headers";
import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dodajDni, dzisiaj, poniedzialek } from "@/lib/daty";
import { analizaZawodnika } from "@/lib/plan/analiza-serwer";
import { daneKalendarza } from "@/lib/plan/kalendarz";
import { CIASTKO_KALENDARZA, czytajKalendarz } from "@/lib/plan/ostatni-kalendarz";
import { stanPlanu, zakresStanu } from "@/lib/plan/stan-planu";
import { mftpZawodnika, progiZawodnika } from "@/lib/plan/progi-serwer";
import { KalendarzTrenera } from "./KalendarzTrenera";
import { Zawody, type WpisZawodow } from "@/components/plan/Zawody";

export const metadata = { title: "Kalendarz" };

const PRZED = 2; // tygodnie wczytane przed wybranym
const PO = 4; // i po nim (dalej doczytuje się przy przewijaniu)

export default async function Kalendarz({ searchParams }: { searchParams: Promise<{ z?: string; w?: string }> }) {
  await requireOnboarded("head_coach");
  const adres = await searchParams;
  // Bez zawodnika w adresie (np. z menu) – wracamy do ostatnio otwartego planu
  const { z, w } = adres.z ? adres : { ...czytajKalendarz((await cookies()).get(CIASTKO_KALENDARZA)?.value), ...(adres.w && { w: adres.w }) };
  const supabase = await createClient();
  const dzis = dzisiaj();
  // Tydzień na górze ekranu; domyślnie poprzedni, pod nim bieżący i następny
  const cel = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? poniedzialek(w) : dodajDni(poniedzialek(dzis), -7);

  const daneZawodnika = (id: string) =>
    Promise.all([
      daneKalendarza(supabase, id, dodajDni(cel, -7 * PRZED), PRZED + 1 + PO, dzis),
      analizaZawodnika(supabase, id, dzis),
      supabase
        .from("races")
        .select("id, name, day, sport, distance, priority, proposed_priority, goal, created_by")
        .eq("athlete_id", id)
        .gte("day", dzis)
        .order("day")
        .limit(30),
    ]);
  // Zawodnik z adresu: dane ruszają od razu, razem z listą (prawa dostępu sprawdza baza)
  const wstepne = z && /^[0-9a-f-]{36}$/i.test(z) ? daneZawodnika(z) : null;
  wstepne?.catch(() => {}); // błąd obsłuży await niżej

  // Dni z planem wszystkich zawodników – do kropek na liście wyboru
  const { jutro, koniec, zapas } = zakresStanu(dzis);
  const [{ data: lista }, biblioteka, kategorie, ...dniPlanu] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, first_name, last_name, email, athlete_profiles(intervals_athlete_id)")
      .eq("role", "athlete")
      .eq("is_active", true)
      .order("last_name"),
    supabase.from("workout_library").select("id, name, sport, category_id, subtype_id, description, steps, exercises, duration_secs, tss_est").order("name"),
    supabase.from("workout_categories").select("id, name, parent_id").order("sort").order("name"),
    supabase.from("plan_items").select("athlete_id, day").eq("motor", false).gte("day", jutro).lte("day", zapas),
    supabase.from("planned_workouts").select("athlete_id, day").is("external_id", null).gte("day", jutro).lte("day", zapas),
    supabase.from("races").select("athlete_id, day").gte("day", jutro).lte("day", koniec),
  ]);
  const dni = new Map<string, string[]>();
  for (const w of dniPlanu.flatMap((x) => (x.data ?? []) as { athlete_id: string; day: string }[])) {
    dni.set(w.athlete_id, [...(dni.get(w.athlete_id) ?? []), w.day]);
  }
  const zawodnicy = (lista ?? []).map((p) => ({
    id: p.id as string,
    nazwa: imieNazwisko(p as { first_name: string | null; last_name: string | null; email: string }),
    polaczony: !!(Array.isArray(p.athlete_profiles) ? p.athlete_profiles[0] : p.athlete_profiles)?.intervals_athlete_id,
    stan: stanPlanu(dni.get(p.id as string) ?? [], dzis),
  }));
  const wybrany = zawodnicy.find((x) => x.id === z) ?? zawodnicy[0];
  if (!wybrany) {
    return (
      <div className="karta">
        <h1 className="naglowek">Kalendarz</h1>
        <p className="text-sm text-szary">Najpierw zaproś zawodników (Zawodnicy → Zaproś).</p>
      </div>
    );
  }

  // Progi i mFTP pochodzą z intervals.icu, więc kalendarz na nie nie czeka – dochodzą, gdy są gotowe
  const progi = progiZawodnika(supabase, wybrany.id);
  const mftp = mftpZawodnika(supabase, wybrany.id, dzis);
  const [tygodnie, { analiza, porownanie }, zawody] = await (wstepne && wybrany.id === z ? wstepne : daneZawodnika(wybrany.id));

  return (
    <>
      <KalendarzTrenera
        key={wybrany.id}
        zawodnicy={zawodnicy}
        zawodnik={wybrany}
        cel={cel}
        dzis={dzis}
        poczatek={tygodnie}
        biblioteka={(biblioteka.data ?? []) as never}
        kategorie={(kategorie.data ?? []) as never}
        progi={progi}
        mftp={mftp}
        analiza={analiza}
        porownanie={porownanie}
      />
      <Zawody
        zawodnikId={wybrany.id}
        rola="trener"
        zawody={(zawody.data ?? []).map((r) => ({ ...(r as WpisZawodow), odZawodnika: r.created_by === wybrany.id }))}
      />
    </>
  );
}
