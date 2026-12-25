import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dataPL, dodajDni, dzisiaj, poniedzialek } from "@/lib/daty";
import { tygodnieObciazenia, type FormaDnia, type ObciazenieDnia } from "@/lib/plan/forma";
import { skrot } from "@/lib/plan/kroki";
import type { TreningMotoryczny } from "@/lib/plan/motoryczny";
import { doliczSesje } from "@/lib/silownia/wyniki";
import { wykonaniaSilowe } from "@/lib/silownia/wyniki-serwer";
import type { Profil } from "@/lib/types";
import { PlanMotoryczny, type Start } from "./PlanMotoryczny";

export const metadata = { title: "Kalendarz" };

const PRIORYTET: Record<string, string> = {
  A: "bg-ostrzezenie-tlo text-ostrzezenie",
  B: "bg-blekit text-glowny",
  C: "bg-tlo text-szary",
};
const TYGODNI = 2;

// Trener motoryczny: własne treningi ze szczegółami, reszta tylko jako TSS dnia.
// RLS w plan_items przepuszcza wyłącznie treningi motoryczne przypisanych zawodników.
export default async function KalendarzMotoryczny({ searchParams }: { searchParams: Promise<{ w?: string; z?: string }> }) {
  await requireOnboarded("sc_coach");
  const { w, z } = await searchParams;
  const dzis = dzisiaj();
  const pon = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? poniedzialek(w) : poniedzialek(dzis);
  const nd = dodajDni(pon, TYGODNI * 7 - 1);
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, first_name, last_name, email").eq("role", "athlete").eq("is_active", true).order("last_name");
  const zawodnicy = ((data ?? []) as Pick<Profil, "id" | "first_name" | "last_name" | "email">[]).map((x) => ({ id: x.id, nazwa: imieNazwisko(x) }));
  const zawodnik = zawodnicy.find((x) => x.id === z) ?? zawodnicy[0];
  if (!zawodnik) return <p className="karta m-0 text-sm text-szary">Trener główny nie przypisał Ci jeszcze zawodników.</p>;

  // Forma i plan także od dziś do początku widoku – potrzebne do prognozy TSB w dalszych tygodniach
  const odDanych = pon < dzis ? pon : dzis;
  const [{ data: obc }, { data: forma }, { data: plan }, { data: wyk }, { data: zawody }, silownia] = await Promise.all([
    supabase.rpc("load_by_day", { p_from: odDanych, p_to: nd }),
    supabase.rpc("sc_forma", { p_from: dodajDni(odDanych, -7), p_to: dzis }),
    supabase
      .from("plan_items")
      .select("id, day, sport, name, description, steps, exercises, duration_secs, tss_est, sent_at, sent_hash, program_sessions(program_id)")
      .eq("athlete_id", zawodnik.id)
      .eq("motor", true)
      .gte("day", pon)
      .lte("day", nd)
      .order("day")
      .order("sort"),
    supabase.rpc("sc_wykonanie", { p_from: pon, p_to: nd }),
    supabase.from("races").select("id, athlete_id, name, day, distance, priority").gte("day", pon).order("day").limit(80),
    wykonaniaSilowe(supabase, { zawodnik: zawodnik.id, od: odDanych, do: nd, zSeriami: true }),
  ]);
  const jego = <T extends { athlete_id: string }>(l: unknown) => ((l ?? []) as T[]).filter((x) => x.athlete_id === zawodnik.id);
  const tygodnie = tygodnieObciazenia(doliczSesje(jego<ObciazenieDnia>(obc), silownia.values()), jego<FormaDnia>(forma), Array.from({ length: TYGODNI }, (_, i) => dodajDni(pon, 7 * i)), dzis);
  const zrobione = new Map(((wyk ?? []) as { plan_id: string; secs: number | null; load: number | null }[]).map((x) => [x.plan_id, { czas: x.secs, tss: x.load }]));
  const wykonanie = (id: string) => {
    const s = silownia.get(id);
    return s ? { czas: s.czas, tss: s.tss, silownia: { serie: s.serie, zPlanu: s.zPlanu, nagranie: !!s.nagranie, uwagi: s.uwagi } } : zrobione.get(id);
  };
  const treningi: TreningMotoryczny[] = (plan ?? []).map((p) => ({
    id: p.id as string,
    day: p.day as string,
    sport: p.sport as string,
    name: p.name as string,
    description: p.description as string | null,
    steps: p.steps,
    exercises: p.exercises,
    program: (p.program_sessions as { program_id?: string } | null)?.program_id ?? null,
    duration_secs: p.duration_secs as number | null,
    tss_est: p.tss_est as number | null,
    wysylka: !p.sent_at ? "niewysłany" : p.sent_hash === skrot(p as Parameters<typeof skrot>[0]) ? "wysłany" : "zmieniony",
    wykonanie: wykonanie(p.id as string) ?? ((p.day as string) < dzis ? "pominięty" : null),
  }));
  const nadchodzace = (zawody ?? []).filter((r) => (r.day as string) >= dzis);

  return (
    <>
      <PlanMotoryczny
        key={`${zawodnik.id}-${pon}`}
        zawodnicy={zawodnicy}
        zawodnik={zawodnik}
        dzis={dzis}
        tygodnie={tygodnie}
        treningi={treningi}
        starty={(zawody ?? []).filter((r) => r.athlete_id === zawodnik.id) as Start[]}
      />

      <section className="karta flex flex-col gap-2" aria-label="Zawody">
        <h2 className="naglowek">Nadchodzące zawody</h2>
        {nadchodzace.length === 0 ? (
          <p className="m-0 text-sm text-szary">Brak zaplanowanych zawodów.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {nadchodzace.map((r) => (
              <li key={r.id as string} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-tlo px-3.5 py-2.5">
                <span className={`znaczek ${PRIORYTET[r.priority as string] ?? "bg-tlo text-szary"}`}>{r.priority ? `priorytet ${r.priority}` : "bez priorytetu"}</span>
                <span className="font-bold">{r.name as string}</span>
                <span className="text-sm text-szary">
                  {zawodnicy.find((x) => x.id === r.athlete_id)?.nazwa} · {dataPL(r.day as string, { day: "numeric", month: "long", year: "numeric" })}
                  {r.distance ? ` · ${r.distance}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
