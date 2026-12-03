import Link from "next/link";
import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dataPL, dniTygodnia, dodajDni, dzisiaj, krotkiDzien, numerTygodnia, poniedzialek } from "@/lib/daty";
import { czas, liczbaPL, procent } from "@/lib/format-sport";
import { skrot } from "@/lib/plan/kroki";
import { KalendarzTrenera, type ElementPlanu, type InnyWpis } from "./KalendarzTrenera";
import { NotatkaPodglad } from "@/components/plan/NotatkaPodglad";
import { Zawody, type WpisZawodow } from "@/components/plan/Zawody";

export const metadata = { title: "Kalendarz" };

export default async function Kalendarz({ searchParams }: { searchParams: Promise<{ z?: string; w?: string }> }) {
  await requireOnboarded("head_coach");
  const { z, w } = await searchParams;
  const supabase = await createClient();
  const dzis = dzisiaj();
  const pon = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? poniedzialek(w) : poniedzialek(dzis);
  const nd = dodajDni(pon, 6);

  const { data: lista } = await supabase
    .from("profiles")
    .select("id, first_name, last_name, email, athlete_profiles(intervals_athlete_id)")
    .eq("role", "athlete")
    .eq("is_active", true)
    .order("last_name");
  const zawodnicy = (lista ?? []).map((p) => ({
    id: p.id as string,
    nazwa: imieNazwisko(p as { first_name: string | null; last_name: string | null; email: string }),
    polaczony: !!(Array.isArray(p.athlete_profiles) ? p.athlete_profiles[0] : p.athlete_profiles)?.intervals_athlete_id,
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
  const id = wybrany.id;

  const [plan, intervals, akt, zawody, notatki, biblioteka, kategorie, ctl, progi] = await Promise.all([
    supabase
      .from("plan_items")
      .select("id, day, sort, sport, name, description, steps, duration_secs, distance_m, tss_est, sent_at, sent_hash, intervals_event_id")
      .eq("athlete_id", id)
      .gte("day", pon)
      .lte("day", nd)
      .order("sort"),
    supabase
      .from("planned_workouts")
      .select("id, day, name, sport, moving_time, training_load, external_id")
      .eq("athlete_id", id)
      .gte("day", pon)
      .lte("day", nd)
      .is("external_id", null),
    supabase
      .from("activities")
      .select("id, day, name, sport, moving_time, training_load, plan_id, app_plan_id, realization_pct")
      .eq("athlete_id", id)
      .gte("day", pon)
      .lte("day", nd)
      .order("start_local"),
    supabase.from("races").select("id, name, day, sport, distance, priority, proposed_priority, goal, created_by").eq("athlete_id", id).gte("day", pon).order("day").limit(30),
    supabase.from("weekly_notes").select("*").eq("athlete_id", id).in("week_start", [dodajDni(pon, -7), pon]),
    supabase.from("workout_library").select("id, name, sport, category_id, subtype_id, description, steps, duration_secs, tss_est").order("name"),
    supabase.from("workout_categories").select("id, name, parent_id").order("sort").order("name"),
    supabase.from("wellness").select("day, ctl").eq("athlete_id", id).lt("day", pon).not("ctl", "is", null).order("day", { ascending: false }).limit(1),
    supabase.from("activities").select("ftp, lthr").eq("athlete_id", id).not("ftp", "is", null).order("day", { ascending: false }).limit(1),
  ]);

  const aktywnosci = akt.data ?? [];
  const elementy: ElementPlanu[] = (plan.data ?? []).map((p) => {
    const hash = skrot(p as { day: string; sport: string; name: string; description: string | null; steps: unknown });
    const wyk = aktywnosci.find((a) => a.app_plan_id === p.id);
    return {
      id: p.id as string,
      day: p.day as string,
      sport: p.sport as string,
      name: p.name as string,
      description: p.description as string | null,
      steps: p.steps,
      duration_secs: p.duration_secs as number | null,
      tss_est: p.tss_est as number | null,
      wysylka: !p.sent_at ? "niewysłany" : p.sent_hash === hash ? "wysłany" : "zmieniony",
      wykonanie: wyk
        ? { id: wyk.id as string, realizacja: wyk.realization_pct as number | null, tss: wyk.training_load as number | null }
        : (p.day as string) < dzis
          ? "pominięty"
          : null,
    };
  });
  const powiazane = new Set(elementy.map((e) => (typeof e.wykonanie === "object" && e.wykonanie ? e.wykonanie.id : "")));
  const inne: InnyWpis[] = [
    ...(intervals.data ?? []).map((p) => {
      const wyk = aktywnosci.find((a) => a.plan_id === p.id);
      if (wyk) powiazane.add(wyk.id as string);
      return {
        id: `i-${p.id}`,
        day: p.day as string,
        rodzaj: "intervals" as const,
        name: (p.name as string | null) ?? "Trening",
        sport: p.sport as string,
        czas: p.moving_time as number | null,
        tss: p.training_load as number | null,
        realizacja: wyk ? ((wyk.realization_pct as number | null) ?? -1) : null,
      };
    }),
  ];
  for (const a of aktywnosci) {
    if (powiazane.has(a.id as string)) continue;
    inne.push({
      id: `a-${a.id}`,
      day: a.day as string,
      rodzaj: "poza-planem",
      name: (a.name as string | null) ?? "Trening",
      sport: a.sport as string,
      czas: a.moving_time as number | null,
      tss: a.training_load as number | null,
      realizacja: null,
      aktywnosc: a.id as string,
    });
  }

  // Podsumowanie tygodnia
  const tssPlan = elementy.reduce((s, e) => s + (e.tss_est ?? 0), 0) + (intervals.data ?? []).reduce((s, p) => s + ((p.training_load as number) ?? 0), 0);
  const tssWyk = aktywnosci.reduce((s, a) => s + ((a.training_load as number) ?? 0), 0);
  const czasWyk = aktywnosci.reduce((s, a) => s + ((a.moving_time as number) ?? 0), 0);
  const czasPlan = elementy.reduce((s, e) => s + (e.duration_secs ?? 0), 0) + (intervals.data ?? []).reduce((s, p) => s + ((p.moving_time as number) ?? 0), 0);
  const doDzis = elementy.filter((e) => e.day <= dzis);
  const wykonane = doDzis.filter((e) => typeof e.wykonanie === "object" && e.wykonanie).length;
  const realizacje = aktywnosci.map((a) => a.realization_pct as number | null).filter((x): x is number => x !== null);
  const sredniaReal = realizacje.length ? realizacje.reduce((s, x) => s + x, 0) / realizacje.length : null;

  // Prognoza CTL na koniec tygodnia (wykonane do wczoraj, potem plan)
  let ctlProg: number | null = (ctl.data?.[0]?.ctl as number | null) ?? null;
  if (ctlProg !== null) {
    for (const d of dniTygodnia(pon)) {
      const tss =
        d < dzis
          ? aktywnosci.filter((a) => a.day === d).reduce((s, a) => s + ((a.training_load as number) ?? 0), 0)
          : elementy.filter((e) => e.day === d).reduce((s, e) => s + (e.tss_est ?? 0), 0) +
            (intervals.data ?? []).filter((p) => p.day === d).reduce((s, p) => s + ((p.training_load as number) ?? 0), 0);
      ctlProg = ctlProg + (tss - ctlProg) / 42;
    }
  }

  const notatkaPoprz = (notatki.data ?? []).find((n) => n.week_start === dodajDni(pon, -7));
  const notatkaTa = (notatki.data ?? []).find((n) => n.week_start === pon);
  const base = (zz: string, ww: string) => `/trener/kalendarz?z=${zz}&w=${ww}`;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Kalendarz</h1>
          <span className="text-sm text-szary">
            Tydz. {numerTygodnia(pon)} · {dataPL(pon)} – {dataPL(nd, { day: "numeric", month: "short", year: "numeric" })}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form action="/trener/kalendarz" className="flex">
            <input type="hidden" name="w" value={pon} />
            <select name="z" defaultValue={id} className="pole min-w-48 py-2.5" aria-label="Zawodnik">
              {zawodnicy.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nazwa}
                </option>
              ))}
            </select>
            <button type="submit" className="przycisk-jasny ml-1 px-4">
              Pokaż
            </button>
          </form>
          <Link href={base(id, dodajDni(pon, -7))} className="przycisk-jasny px-4" aria-label="Poprzedni tydzień">
            ←
          </Link>
          <Link href={base(id, dzis)} className="przycisk-jasny px-4">
            Dziś
          </Link>
          <Link href={base(id, dodajDni(pon, 7))} className="przycisk-jasny px-4" aria-label="Następny tydzień">
            →
          </Link>
          <Link href="/trener/biblioteka" className="przycisk-jasny px-4">
            Biblioteka
          </Link>
        </div>
      </div>

      <section className="karta grid grid-cols-2 gap-3 sm:grid-cols-5" aria-label="Podsumowanie tygodnia">
        {[
          ["TSS plan / wyk.", `${liczbaPL(tssPlan)} / ${liczbaPL(tssWyk)}`],
          ["Czas plan / wyk.", `${czas(czasPlan)} / ${czas(czasWyk)}`],
          ["Wykonane treningi", doDzis.length ? `${wykonane} z ${doDzis.length}` : "—"],
          ["Realizacja interwałów", procent(sredniaReal)],
          ["CTL na koniec tyg.", ctlProg === null ? "—" : liczbaPL(ctlProg)],
        ].map(([e, v]) => (
          <div key={e} className="flex flex-col">
            <span className="etykieta">{e}</span>
            <span className="text-lg font-extrabold">{v}</span>
          </div>
        ))}
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        <NotatkaPodglad notatka={notatkaPoprz ?? null} tytul={`Notatka zawodnika – tydz. ${numerTygodnia(dodajDni(pon, -7))}`} />
        {notatkaTa && <NotatkaPodglad notatka={notatkaTa} tytul={`Notatka zawodnika – tydz. ${numerTygodnia(pon)}`} />}
      </div>

      <KalendarzTrenera
        zawodnik={wybrany}
        pon={pon}
        dzis={dzis}
        dni={dniTygodnia(pon).map((d) => ({ dzien: d, etykieta: `${krotkiDzien(d)} ${dataPL(d)}` }))}
        elementy={elementy}
        inne={inne}
        biblioteka={(biblioteka.data ?? []) as never}
        kategorie={(kategorie.data ?? []) as never}
        progi={{ ftp: (progi.data?.[0]?.ftp as number | null) ?? null, lthr: (progi.data?.[0]?.lthr as number | null) ?? null }}
      />

      <Zawody
        zawodnikId={id}
        rola="trener"
        zawody={(zawody.data ?? []).map((r) => ({ ...(r as WpisZawodow), odZawodnika: r.created_by === id }))}
      />
    </>
  );
}
