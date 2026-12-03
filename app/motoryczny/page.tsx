import { requireOnboarded, imieNazwisko, inicjaly } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dataPL, dodajDni, dzisiaj, poniedzialek } from "@/lib/daty";
import { czasGodz, liczbaPL } from "@/lib/format-sport";
import type { Profil } from "@/lib/types";

export const metadata = { title: "Moi zawodnicy" };

type Obc = { athlete_id: string; day: string; actual_load: number | null; actual_secs: number | null; planned_load: number | null; planned_secs: number | null; sessions: number; planned_sessions: number };

export default async function MoiZawodnicy() {
  const ja = await requireOnboarded("sc_coach");
  const supabase = await createClient();
  const pon = poniedzialek(dzisiaj());
  const ponPoprz = dodajDni(pon, -7);

  // RLS: tylko przypisani zawodnicy; obciążenie przez funkcję load_by_day (bez wellness i szczegółów).
  const [{ data }, { data: obc }, { data: alerty }] = await Promise.all([
    supabase.from("profiles").select("id, first_name, last_name, email, is_active").eq("role", "athlete").eq("is_active", true).order("last_name"),
    supabase.rpc("load_by_day", { p_from: ponPoprz, p_to: dodajDni(pon, 6) }),
    supabase.from("alerts").select("id, athlete_id, day, title, detail, severity").is("resolved_at", null).gte("day", dodajDni(dzisiaj(), -14)).order("day", { ascending: false }),
  ]);
  const zawodnicy = (data ?? []) as Pick<Profil, "id" | "first_name" | "last_name" | "email">[];
  const o = (obc ?? []) as Obc[];
  const suma = (lista: Obc[], k: keyof Obc) => lista.reduce((s, x) => s + ((x[k] as number | null) ?? 0), 0);

  return (
    <>
      <header className="relative flex flex-col gap-2 overflow-hidden rounded-[28px] bg-glowny p-[30px] text-white">
        <span className="font-mono text-xs tracking-[0.08em] text-blekit-jasny">TRENER MOTORYCZNY</span>
        <h1 className="m-0 text-[34px] leading-[1.05] font-extrabold tracking-[-0.03em]">Cześć{ja.first_name ? `, ${ja.first_name}` : ""}</h1>
        <span className="text-[15px] text-[#E3F4FC]">Masz {zawodnicy.length} przypisanych zawodników</span>
      </header>

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek">Obciążenie</h2>
        {zawodnicy.length === 0 ? (
          <p className="m-0 text-sm text-szary">Trener główny nie przypisał Ci jeszcze zawodników.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="text-left font-mono text-[11px] tracking-[0.06em] text-szary">
                  <th className="border-b border-atrament p-2 font-medium">ZAWODNIK</th>
                  <th className="border-b border-atrament p-2 text-right font-medium">POPRZEDNI TYDZIEŃ</th>
                  <th className="border-b border-atrament p-2 text-right font-medium">TEN TYDZIEŃ – ZAPLANOWANE</th>
                  <th className="border-b border-atrament p-2 text-right font-medium">TEN TYDZIEŃ – WYKONANE</th>
                </tr>
              </thead>
              <tbody>
                {zawodnicy.map((z) => {
                  const poprz = o.filter((x) => x.athlete_id === z.id && x.day < pon);
                  const ten = o.filter((x) => x.athlete_id === z.id && x.day >= pon);
                  return (
                    <tr key={z.id} className="border-b border-linia">
                      <td className="p-2">
                        <span className="flex items-center gap-2.5 font-bold">
                          <span className="flex size-8 items-center justify-center rounded-full bg-blekit text-xs text-glowny">{inicjaly(z)}</span>
                          {imieNazwisko(z)}
                        </span>
                      </td>
                      <td className="p-2 text-right font-mono">
                        TSS {liczbaPL(suma(poprz, "actual_load"))} · {czasGodz(suma(poprz, "actual_secs"))}
                      </td>
                      <td className="p-2 text-right font-mono">
                        TSS {liczbaPL(suma(ten, "planned_load"))} · {czasGodz(suma(ten, "planned_secs"))}
                      </td>
                      <td className="p-2 text-right font-mono text-szary">
                        TSS {liczbaPL(suma(ten, "actual_load"))} · {suma(ten, "sessions")}/{suma(ten, "planned_sessions")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Alerty</h2>
        {(alerty ?? []).length === 0 ? (
          <p className="m-0 text-sm text-szary">Brak alertów u Twoich zawodników.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {(alerty ?? []).map((a) => (
              <li key={a.id as number} className="grid grid-cols-[4px_1fr] gap-3 border-t border-linia py-2.5 first:border-t-0">
                <span className={`rounded-sm ${a.severity === "warn" ? "bg-ostrzezenie-jasny" : "bg-akcent"}`} />
                <span className="flex flex-col gap-0.5">
                  <span className="font-mono text-[11px] font-semibold tracking-[0.06em] text-ostrzezenie uppercase">{a.title as string}</span>
                  <span className="text-sm font-bold">{imieNazwisko(zawodnicy.find((z) => z.id === a.athlete_id) ?? { first_name: null, last_name: null, email: "" })}</span>
                  <span className="text-[13px] text-szary">
                    {a.detail as string} · {dataPL(a.day as string)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 text-xs text-szary">Kalendarz zawodów – Etap 3. Import treningów z Excela – Etap 6.</p>
      </section>
    </>
  );
}
