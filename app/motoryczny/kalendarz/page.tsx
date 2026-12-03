import Link from "next/link";
import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dataPL, dniTygodnia, dodajDni, dzisiaj, krotkiDzien, numerTygodnia, poniedzialek } from "@/lib/daty";
import { czasGodz, liczbaPL } from "@/lib/format-sport";
import type { Profil } from "@/lib/types";

export const metadata = { title: "Kalendarz" };

type Obc = { athlete_id: string; day: string; actual_load: number | null; actual_secs: number | null; planned_load: number | null; planned_secs: number | null; sessions: number; planned_sessions: number };

const PRIORYTET: Record<string, string> = {
  A: "bg-ostrzezenie-tlo text-ostrzezenie",
  B: "bg-blekit text-glowny",
  C: "bg-tlo text-szary",
};

// Trener motoryczny: obciążenie zaplanowane / wykonane dzień po dniu i zawody przypisanych zawodników.
// RLS: tylko przypisani zawodnicy, obciążenie wyłącznie przez load_by_day (bez szczegółów treningów i wellness).
export default async function KalendarzMotoryczny({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  await requireOnboarded("sc_coach");
  const { w } = await searchParams;
  const dzis = dzisiaj();
  const pon = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? poniedzialek(w) : poniedzialek(dzis);
  const nd = dodajDni(pon, 6);
  const supabase = await createClient();
  const [{ data }, { data: obc }, { data: zawody }] = await Promise.all([
    supabase.from("profiles").select("id, first_name, last_name, email").eq("role", "athlete").eq("is_active", true).order("last_name"),
    supabase.rpc("load_by_day", { p_from: pon, p_to: nd }),
    supabase.from("races").select("id, athlete_id, name, day, distance, priority").gte("day", dzis).order("day").limit(60),
  ]);
  const zawodnicy = (data ?? []) as Pick<Profil, "id" | "first_name" | "last_name" | "email">[];
  const o = (obc ?? []) as Obc[];
  const dni = dniTygodnia(pon);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Kalendarz</h1>
          <span className="text-sm text-szary">
            Tydz. {numerTygodnia(pon)} · {dataPL(pon)} – {dataPL(nd)} · plan / wykonanie (TSS)
          </span>
        </div>
        <div className="flex gap-1">
          <Link href={`/motoryczny/kalendarz?w=${dodajDni(pon, -7)}`} className="przycisk-jasny px-4" aria-label="Poprzedni tydzień">
            ←
          </Link>
          <Link href="/motoryczny/kalendarz" className="przycisk-jasny px-4">
            Dziś
          </Link>
          <Link href={`/motoryczny/kalendarz?w=${dodajDni(pon, 7)}`} className="przycisk-jasny px-4" aria-label="Następny tydzień">
            →
          </Link>
        </div>
      </div>

      <section className="karta overflow-x-auto">
        {zawodnicy.length === 0 ? (
          <p className="m-0 text-sm text-szary">Trener główny nie przypisał Ci jeszcze zawodników.</p>
        ) : (
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr className="text-left font-mono text-[11px] tracking-[0.06em] text-szary">
                <th className="border-b border-atrament p-2 font-medium">ZAWODNIK</th>
                {dni.map((d) => (
                  <th key={d} className={`border-b border-atrament p-2 text-center font-medium uppercase ${d === dzis ? "text-glowny" : ""}`}>
                    {krotkiDzien(d)} {dataPL(d, { day: "numeric" })}
                  </th>
                ))}
                <th className="border-b border-atrament p-2 text-right font-medium">TYDZIEŃ</th>
              </tr>
            </thead>
            <tbody>
              {zawodnicy.map((z) => {
                const moje = o.filter((x) => x.athlete_id === z.id);
                const startDnia = (d: string) => (zawody ?? []).find((r) => r.athlete_id === z.id && r.day === d);
                const planT = moje.reduce((s, x) => s + (x.planned_load ?? 0), 0);
                const wykT = moje.reduce((s, x) => s + (x.actual_load ?? 0), 0);
                return (
                  <tr key={z.id} className="border-b border-linia">
                    <td className="p-2 font-bold">{imieNazwisko(z)}</td>
                    {dni.map((d) => {
                      const x = moje.find((y) => y.day === d);
                      const r = startDnia(d);
                      return (
                        <td key={d} className="p-2 text-center font-mono text-xs">
                          {r && <span className={`znaczek mb-1 ${PRIORYTET[r.priority as string] ?? "bg-tlo text-szary"}`}>start {(r.priority as string | null) ?? ""}</span>}
                          {x && (x.planned_load || x.actual_load) ? (
                            <span className="block">
                              {liczbaPL(x.planned_load)} / <span className="text-szary">{d <= dzis ? liczbaPL(x.actual_load) : "—"}</span>
                            </span>
                          ) : (
                            !r && <span className="text-szary-jasny">·</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="p-2 text-right font-mono text-xs">
                      {liczbaPL(planT)} / {liczbaPL(wykT)}
                      <span className="block text-szary">{czasGodz(moje.reduce((s, x) => s + (x.planned_secs ?? 0), 0))} plan</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="karta flex flex-col gap-2" aria-label="Zawody">
        <h2 className="naglowek">Nadchodzące zawody</h2>
        {(zawody ?? []).length === 0 ? (
          <p className="m-0 text-sm text-szary">Brak zaplanowanych zawodów.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {(zawody ?? []).map((r) => (
              <li key={r.id as string} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-tlo px-3.5 py-2.5">
                <span className={`znaczek ${PRIORYTET[r.priority as string] ?? "bg-white text-szary"}`}>{r.priority ? `priorytet ${r.priority}` : "bez priorytetu"}</span>
                <span className="font-bold">{r.name as string}</span>
                <span className="text-sm text-szary">
                  {imieNazwisko(zawodnicy.find((z) => z.id === r.athlete_id) ?? { first_name: null, last_name: null, email: "" })} ·{" "}
                  {dataPL(r.day as string, { day: "numeric", month: "long", year: "numeric" })}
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
