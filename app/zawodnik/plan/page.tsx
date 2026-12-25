import Link from "next/link";
import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dataPL, dniTygodnia, dodajDni, dzisiaj, krotkiDzien, poniedzialek } from "@/lib/daty";
import { czas, liczbaPL, NAZWA_SPORTU, procent, rodzajSportu } from "@/lib/format-sport";
import { opisKroku, parsujKroki, rozwin, SPORTY } from "@/lib/plan/kroki";
import { progiDla } from "@/lib/plan/progi";
import { progiZawodnika } from "@/lib/plan/progi-serwer";
import { Zawody, type WpisZawodow } from "@/components/plan/Zawody";
import { PrzyciskOceny } from "@/components/ocena/OcenaTreningu";
import { ocenaZ } from "@/lib/ocena";
import { CwiczeniaZFilmem } from "@/components/silownia/CwiczeniaZFilmem";
import { POLA_CWICZENIA, type Cwiczenie } from "@/lib/silownia/cwiczenia";
import { PrzyciskTreningu } from "@/components/silownia/PrzyciskTreningu";
import { stanySesji } from "@/lib/silownia/wyniki-serwer";
import { kluczSesji } from "@/lib/silownia/trening";
import { jestOcena } from "@/lib/silownia/ocena";
import { noweOdpowiedzi, zgodaOceny } from "@/lib/silownia/ocena-serwer";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { parsujCwiczenia } from "@/lib/plan/cwiczenia";
import { Schodki } from "@/components/plan/Schodki";

export const metadata = { title: "Plan" };

export default async function PlanZawodnika({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const ja = await requireOnboarded("athlete");
  const { w } = await searchParams;
  const dzis = dzisiaj();
  const pon = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? poniedzialek(w) : poniedzialek(dzis);
  const nd = dodajDni(pon, 6);
  const supabase = await createClient();
  const [{ data: plan }, { data: zIntervals }, { data: akt }, { data: zawody }, progi, { data: komentarze }] = await Promise.all([
    supabase.from("plan_items").select("id, day, sport, name, description, steps, exercises, motor, duration_secs, distance_m, tss_est, program_session_id, program_week").eq("athlete_id", ja.id).gte("day", pon).lte("day", nd).order("sort"),
    supabase
      .from("planned_workouts")
      .select("id, day, name, sport, moving_time, training_load, description")
      .eq("athlete_id", ja.id)
      .gte("day", pon)
      .lte("day", nd)
      .is("external_id", null)
      .order("day"),
    supabase.from("activities").select("id, day, name, sport, moving_time, training_load, plan_id, app_plan_id, realization_pct, activity_feedback(feel, fatigue, comment)").eq("athlete_id", ja.id).gte("day", pon).lte("day", nd).order("start_local"),
    supabase.from("races").select("id, name, day, sport, distance, priority, proposed_priority, goal").eq("athlete_id", ja.id).gte("day", dzis).order("day").limit(20),
    progiZawodnika(supabase, ja.id),
    supabase.from("plan_comments").select("id, day, content").eq("athlete_id", ja.id).eq("visible", true).gte("day", pon).lte("day", nd).order("created_at"),
  ]);

  // Filmy i opisy ćwiczeń z programu siłowego; RLS pokazuje zawodnikowi tylko ćwiczenia z jego programów
  const zBiblioteki = (plan ?? []).some((x) => parsujCwiczenia(x.exercises).some((c) => c.cw));
  const zSilowni = (plan ?? []).some((x) => x.program_session_id);
  const [{ data: cw }, statusy, ustawienia, odpowiedzi, zgoda] = await Promise.all([
    zBiblioteki ? supabase.from("exercises").select(POLA_CWICZENIA) : { data: [] },
    stanySesji(supabase, (plan ?? []).map((x) => x.program_session_id as string | null)),
    getAppSettings(),
    zSilowni ? noweOdpowiedzi(supabase, ja.id) : null,
    zSilowni ? zgodaOceny(supabase, ja.id) : null,
  ]);
  const silownia = modulWidoczny(ustawienia, "trening_silowy", "zawodnik");
  const biblioteka = (cw ?? []) as unknown as Cwiczenie[];

  const ocena = (y: NonNullable<typeof akt>[number]) => (
    <PrzyciskOceny
      id={y.id as string}
      nazwa={(y.name as string | null) ?? NAZWA_SPORTU[rodzajSportu(y.sport as string)]}
      opis={dataPL(y.day as string, { weekday: "short", day: "numeric", month: "short" })}
      ocena={ocenaZ(y)}
    />
  );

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
          const kom = (komentarze ?? []).filter((x) => x.day === dz);
          const powiazane = new Set<string>();
          const wykonanie = (wyk: (typeof a)[number] | undefined, przeszly: boolean, sesja?: string) => {
            if (wyk) powiazane.add(wyk.id as string);
            return wyk ? (
              <Link href={`/zawodnik/raport?a=${wyk.id}`} className="znaczek shrink-0 bg-ok-tlo text-ok no-underline">
                {wyk.realization_pct !== null ? procent(wyk.realization_pct as number) : "wykonany"}
              </Link>
            ) : sesja === "zakonczony" ? (
              <span className="znaczek shrink-0 bg-ok-tlo text-ok">zrobiony</span>
            ) : sesja === "w_trakcie" ? (
              <span className="znaczek shrink-0 bg-blekit text-glowny">zaczęty</span>
            ) : (
              <span className={`znaczek shrink-0 ${przeszly ? "bg-ostrzezenie-tlo text-ostrzezenie" : "bg-tlo text-szary"}`}>
                {przeszly ? "pominięty" : "zaplanowany"}
              </span>
            );
          };
          const elementyPlanu = p.map((x) => {
            const struktura = parsujKroki(x.steps);
            const kroki = rozwin(struktura);
            const wyk = a.find((y) => y.app_plan_id === x.id);
            const sesja = x.program_session_id ? { id: x.program_session_id as string, tydzien: x.program_week as number } : null;
            const stan = sesja ? statusy.get(kluczSesji(sesja.id, sesja.tydzien)) : undefined;
            const status = stan?.status;
            const czeka = !sesja ? undefined : odpowiedzi?.has(kluczSesji(sesja.id, sesja.tydzien)) ? "odpowiedz" : zgoda !== "brak" && !jestOcena(stan?.ocena) ? "ocena" : undefined;
            return (
              <div key={x.id as string} className="flex flex-col gap-2">
              <details className="group">
                <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <span className="flex min-w-0 flex-[1_1_55%] flex-col">
                    <span className="font-bold">{x.name as string}</span>
                    <span className="text-[13px] text-szary">
                      {SPORTY.find((s) => s.kod === x.sport)?.nazwa ?? NAZWA_SPORTU[rodzajSportu(x.sport as string)]} · {czas(x.duration_secs as number | null)}
                      {x.tss_est ? ` · TSS ~${liczbaPL(x.tss_est as number)}` : ""}
                      {x.motor ? " · trener motoryczny" : ""}
                      <span className="text-glowny group-open:hidden"> · szczegóły</span>
                    </span>
                  </span>
                  {wykonanie(wyk, dz < dzis, status)}
                  {struktura.length > 0 && <Schodki kroki={struktura} sport={x.sport as string} className="h-5 w-full group-open:hidden" />}
                </summary>
                <div className="mt-2 flex flex-col gap-1.5 rounded-2xl bg-tlo p-3 text-sm">
                  {struktura.length > 0 && <Schodki kroki={struktura} sport={x.sport as string} className="h-24 w-full rounded bg-tlo" />}
                  {x.description && <p className="m-0 whitespace-pre-line">{x.description as string}</p>}
                  <CwiczeniaZFilmem lista={parsujCwiczenia(x.exercises)} biblioteka={biblioteka} />
                  {kroki.length > 0 && (
                    <ol className="m-0 flex flex-col gap-0.5 pl-5">
                      {kroki.map((k, i) => (
                        <li key={i}>{opisKroku(k, progiDla(progi, x.sport as string), x.sport as string)}</li>
                      ))}
                    </ol>
                  )}
                </div>
              </details>
              {sesja && silownia && <PrzyciskTreningu sesja={sesja.id} tydzien={sesja.tydzien} status={status} dzien={dz} dzis={dzis} czeka={czeka} />}
              {/* trening z programu ocenia się na jego ekranie */}
              {wyk && (!(sesja && silownia && status) || ocenaZ(wyk)) && ocena(wyk)}
              </div>
            );
          });
          const elementyIntervals = pi.map((x) => {
            const wyk = a.find((y) => y.plan_id === x.id);
            return (
            <div key={x.id as string} className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-3">
              <span className="flex flex-col">
                <span className="font-bold">{(x.name as string | null) ?? NAZWA_SPORTU[rodzajSportu(x.sport as string)]}</span>
                <span className="text-[13px] text-szary">
                  z intervals.icu · {czas(x.moving_time as number | null)}
                  {x.training_load ? ` · TSS ${liczbaPL(x.training_load as number)}` : ""}
                </span>
              </span>
              {wykonanie(wyk, dz < dzis)}
            </div>
            {wyk && ocena(wyk)}
            </div>
            );
          });
          const pozaPlanem = a.filter((y) => !powiazane.has(y.id as string));

          if (!p.length && !pi.length && !a.length && !kom.length) {
            return (
              <li key={dz} className={`flex items-center gap-3 rounded-lg px-4 py-3 ${dz === dzis ? "bg-okno shadow-karta" : ""}`}>
                <span className="w-12 text-[13px] text-szary first-letter:uppercase">
                  {krotkiDzien(dz)} {dataPL(dz, { day: "numeric" })}
                </span>
                <span className="text-sm text-szary">wolne</span>
              </li>
            );
          }
          return (
            <li key={dz} className={`flex flex-col gap-2 rounded-lg p-4 ${dz === dzis ? "bg-okno outline-2 -outline-offset-2 outline-akcent" : "bg-okno shadow-karta"}`}>
              <span className="text-[13px] text-szary first-letter:uppercase">
                {krotkiDzien(dz)} {dataPL(dz)} {dz === dzis ? "· dziś" : ""}
              </span>
              {kom.map((k) => (
                <p key={k.id as string} className="m-0 rounded border-l-2 border-akcent bg-tlo px-2.5 py-1.5 text-[13px] whitespace-pre-line [overflow-wrap:anywhere]">
                  <b>Trener:</b> {k.content as string}
                </p>
              ))}
              {elementyPlanu}
              {elementyIntervals}
              {pozaPlanem.map((y) => (
                <div key={y.id as string} className="flex flex-col gap-2">
                <Link href={`/zawodnik/raport?a=${y.id}`} className="flex items-center justify-between gap-3 text-atrament no-underline">
                  <span className="flex flex-col">
                    <span className="font-bold">{(y.name as string | null) ?? NAZWA_SPORTU[rodzajSportu(y.sport as string)]}</span>
                    <span className="text-[13px] text-szary">poza planem · {czas(y.moving_time as number | null)}</span>
                  </span>
                  <span className="znaczek bg-blekit text-glowny">raport</span>
                </Link>
                {ocena(y)}
                </div>
              ))}
            </li>
          );
        })}
      </ol>

      <Zawody zawodnikId={ja.id} rola="zawodnik" zawody={(zawody ?? []) as WpisZawodow[]} />
    </>
  );
}
