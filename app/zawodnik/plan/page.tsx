import Link from "next/link";
import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dataPL, dniTygodnia, dodajDni, dzisiaj, krotkiDzien, poniedzialek } from "@/lib/daty";
import { czas, liczbaPL, NAZWA_SPORTU, procent, rodzajSportu } from "@/lib/format-sport";
import { opisKroku, parsujKroki, rozwin, SPORTY } from "@/lib/plan/kroki";
import { Zawody, type WpisZawodow } from "@/components/plan/Zawody";
import { Schodki } from "@/components/plan/Schodki";

export const metadata = { title: "Plan" };

export default async function PlanZawodnika({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const ja = await requireOnboarded("athlete");
  const { w } = await searchParams;
  const dzis = dzisiaj();
  const pon = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? poniedzialek(w) : poniedzialek(dzis);
  const nd = dodajDni(pon, 6);
  const supabase = await createClient();
  const [{ data: plan }, { data: zIntervals }, { data: akt }, { data: zawody }, { data: progi }] = await Promise.all([
    supabase.from("plan_items").select("id, day, sport, name, description, steps, duration_secs, distance_m, tss_est").eq("athlete_id", ja.id).gte("day", pon).lte("day", nd).order("sort"),
    supabase
      .from("planned_workouts")
      .select("id, day, name, sport, moving_time, training_load, description")
      .eq("athlete_id", ja.id)
      .gte("day", pon)
      .lte("day", nd)
      .is("external_id", null)
      .order("day"),
    supabase.from("activities").select("id, day, name, sport, moving_time, training_load, plan_id, app_plan_id, realization_pct").eq("athlete_id", ja.id).gte("day", pon).lte("day", nd).order("start_local"),
    supabase.from("races").select("id, name, day, sport, distance, priority, proposed_priority, goal").eq("athlete_id", ja.id).gte("day", dzis).order("day").limit(20),
    supabase.from("activities").select("ftp, lthr").eq("athlete_id", ja.id).not("ftp", "is", null).order("day", { ascending: false }).limit(1),
  ]);
  const prog = { ftp: (progi?.[0]?.ftp as number | null) ?? null, lthr: (progi?.[0]?.lthr as number | null) ?? null };

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Plan</h1>
        <div className="flex gap-1">
          <Link href={`/zawodnik/plan?w=${dodajDni(pon, -7)}`} aria-label="Poprzedni tydzień" className="przycisk-jasny px-4">
            ←
          </Link>
          <Link href={`/zawodnik/plan?w=${dodajDni(pon, 7)}`} aria-label="Następny tydzień" className="przycisk-jasny px-4">
            →
          </Link>
        </div>
      </div>
      <p className="m-0 text-sm text-szary">
        {dataPL(pon)} – {dataPL(nd)} · treningi trafiają na zegarek przez intervals.icu
      </p>

      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {dniTygodnia(pon).map((dz) => {
          const p = (plan ?? []).filter((x) => x.day === dz);
          const pi = (zIntervals ?? []).filter((x) => x.day === dz);
          const a = (akt ?? []).filter((x) => x.day === dz);
          const powiazane = new Set<string>();
          const wykonanie = (wyk: (typeof a)[number] | undefined, przeszly: boolean) => {
            if (wyk) powiazane.add(wyk.id as string);
            return wyk ? (
              <Link href={`/zawodnik/raport?a=${wyk.id}`} className="znaczek shrink-0 bg-[#E4F4EA] text-ok no-underline">
                {wyk.realization_pct !== null ? procent(wyk.realization_pct as number) : "wykonany"}
              </Link>
            ) : (
              <span className={`znaczek shrink-0 ${przeszly ? "bg-ostrzezenie-tlo text-ostrzezenie" : "bg-[#EEF3F7] text-szary"}`}>
                {przeszly ? "pominięty" : "zaplanowany"}
              </span>
            );
          };
          const elementyPlanu = p.map((x) => {
            const struktura = parsujKroki(x.steps);
            const kroki = rozwin(struktura);
            return (
              <details key={x.id as string} className="group">
                <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <span className="flex flex-col">
                    <span className="font-bold">{x.name as string}</span>
                    <span className="text-[13px] text-szary">
                      {SPORTY.find((s) => s.kod === x.sport)?.nazwa ?? NAZWA_SPORTU[rodzajSportu(x.sport as string)]} · {czas(x.duration_secs as number | null)}
                      {x.tss_est ? ` · TSS ~${liczbaPL(x.tss_est as number)}` : ""}
                      <span className="text-glowny group-open:hidden"> · szczegóły</span>
                    </span>
                  </span>
                  {wykonanie(
                    a.find((y) => y.app_plan_id === x.id),
                    dz < dzis
                  )}
                  {struktura.length > 0 && <Schodki kroki={struktura} sport={x.sport as string} className="h-5 w-full group-open:hidden" />}
                </summary>
                <div className="mt-2 flex flex-col gap-1.5 rounded-2xl bg-tlo p-3 text-sm">
                  {struktura.length > 0 && <Schodki kroki={struktura} sport={x.sport as string} className="h-24 w-full rounded bg-white" />}
                  {x.description && <p className="m-0 whitespace-pre-line">{x.description as string}</p>}
                  {kroki.length > 0 && (
                    <ol className="m-0 flex flex-col gap-0.5 pl-5">
                      {kroki.map((k, i) => (
                        <li key={i}>{opisKroku(k, prog, x.sport as string)}</li>
                      ))}
                    </ol>
                  )}
                </div>
              </details>
            );
          });
          const elementyIntervals = pi.map((x) => (
            <div key={x.id as string} className="flex items-start justify-between gap-3">
              <span className="flex flex-col">
                <span className="font-bold">{(x.name as string | null) ?? NAZWA_SPORTU[rodzajSportu(x.sport as string)]}</span>
                <span className="text-[13px] text-szary">
                  z intervals.icu · {czas(x.moving_time as number | null)}
                  {x.training_load ? ` · TSS ${liczbaPL(x.training_load as number)}` : ""}
                </span>
              </span>
              {wykonanie(
                a.find((y) => y.plan_id === x.id),
                dz < dzis
              )}
            </div>
          ));
          const pozaPlanem = a.filter((y) => !powiazane.has(y.id as string));

          if (!p.length && !pi.length && !a.length) {
            return (
              <li key={dz} className={`flex items-center gap-3 rounded-lg px-4 py-3 ${dz === dzis ? "bg-white" : ""}`}>
                <span className="w-12 font-mono text-xs text-szary uppercase">
                  {krotkiDzien(dz)} {dataPL(dz, { day: "numeric" })}
                </span>
                <span className="text-sm text-szary">wolne</span>
              </li>
            );
          }
          return (
            <li key={dz} className={`flex flex-col gap-2 rounded-lg bg-white p-3 shadow-[0_6px_20px_rgba(10,42,66,0.06)] ${dz === dzis ? "ring-2 ring-akcent" : ""}`}>
              <span className="font-mono text-xs text-szary uppercase">
                {krotkiDzien(dz)} {dataPL(dz)} {dz === dzis ? "· dziś" : ""}
              </span>
              {elementyPlanu}
              {elementyIntervals}
              {pozaPlanem.map((y) => (
                <Link key={y.id as string} href={`/zawodnik/raport?a=${y.id}`} className="flex items-center justify-between gap-3 text-atrament no-underline">
                  <span className="flex flex-col">
                    <span className="font-bold">{(y.name as string | null) ?? NAZWA_SPORTU[rodzajSportu(y.sport as string)]}</span>
                    <span className="text-[13px] text-szary">poza planem · {czas(y.moving_time as number | null)}</span>
                  </span>
                  <span className="znaczek bg-blekit text-glowny">raport</span>
                </Link>
              ))}
            </li>
          );
        })}
      </ol>

      <Zawody zawodnikId={ja.id} rola="zawodnik" zawody={(zawody ?? []) as WpisZawodow[]} />
    </>
  );
}
