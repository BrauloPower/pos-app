import Link from "next/link";
import { requireOnboarded, imieNazwisko, inicjaly } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { doliczSesje } from "@/lib/silownia/wyniki";
import { wykonaniaSilowe } from "@/lib/silownia/wyniki-serwer";
import { pobierzWskazniki } from "@/lib/wskazniki";
import { dataPL, dodajDni, dzisiaj, numerTygodnia, poniedzialek } from "@/lib/daty";
import { kolorRealizacji, liczbaPL, NAZWA_SPORTU, procent, rodzajSportu } from "@/lib/format-sport";
import { LegendaPlanWykonanie, SlupkiPlanWykonanie, Sparkline } from "@/components/wykresy";
import { Pierscien } from "@/components/Pierscien";
import { zamknijAlert } from "./ustawienia/intervals-actions";
import type { Profil } from "@/lib/types";

const DNI = ["Niedziela", "Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek", "Sobota"];

type Obciazenie = { athlete_id: string; day: string; actual_load: number | null; planned_load: number | null; sessions: number; planned_sessions: number };
type Well = { athlete_id: string; day: string; ctl: number | null; atl: number | null; hrv: number | null };
type Ostatni = { athlete_id: string; day: string; name: string | null; sport: string | null; realization_pct: number | null };
type Alert = { id: number; athlete_id: string; day: string; title: string; detail: string | null; severity: string; activity_id: string | null };

export default async function Pulpit() {
  const profil = await requireOnboarded("head_coach");
  const supabase = await createClient();
  const widocznosc = await pobierzWskazniki();
  const naPulpicie = (k: string) => widocznosc(k, "dashboard");

  const dzis = dzisiaj();
  const pon = poniedzialek(dzis);
  const od8 = dodajDni(pon, -49);

  const [{ data: zawodnicy }, { data: obc }, { data: well }, { data: ostatnie }, { data: alerty }, silownia] = await Promise.all([
    supabase.from("profiles").select("id, first_name, last_name, email, onboarded_at, is_active").eq("role", "athlete").order("last_name"),
    supabase.rpc("load_by_day", { p_from: od8, p_to: dodajDni(pon, 6) }),
    supabase.from("wellness").select("athlete_id, day, ctl, atl, hrv").gte("day", dodajDni(dzis, -42)).order("day"),
    supabase.from("activities").select("athlete_id, day, name, sport, realization_pct").gte("day", dodajDni(dzis, -14)).order("start_local", { ascending: false }),
    supabase.from("alerts").select("id, athlete_id, day, title, detail, severity, activity_id").is("resolved_at", null).order("day", { ascending: false }).order("id", { ascending: false }).limit(40),
    wykonaniaSilowe(supabase, { od: od8, do: dodajDni(pon, 6) }),
  ]);

  const lista = ((zawodnicy ?? []) as Pick<Profil, "id" | "first_name" | "last_name" | "email" | "onboarded_at" | "is_active">[]).filter((z) => z.is_active);
  const aktywni = lista.filter((z) => z.onboarded_at);
  const nazwa = new Map(lista.map((z) => [z.id, imieNazwisko(z)]));
  const obciazenie = doliczSesje((obc ?? []) as Obciazenie[], silownia.values());
  const wellness = (well ?? []) as Well[];
  const treningi = (ostatnie ?? []) as Ostatni[];
  const sygnaly = ((alerty ?? []) as Alert[]).filter((a) => nazwa.has(a.athlete_id));

  // KPI
  const dzisPlan = obciazenie.filter((o) => o.day === dzis).reduce((s, o) => s + o.planned_sessions, 0);
  const dzisWyk = obciazenie.filter((o) => o.day === dzis).reduce((s, o) => s + o.sessions, 0);
  const real7 = treningi.filter((t) => t.day > dodajDni(dzis, -7) && t.realization_pct !== null).map((t) => t.realization_pct!);
  const realSr = real7.length ? real7.reduce((a, b) => a + b, 0) / real7.length : null;

  const kpi = [
    { l: "Aktywni", v: String(aktywni.length), s: `zaproszeni: ${lista.length - aktywni.length}` },
    { l: "Realizacja, 7 dni", v: procent(realSr), s: "średnio, treningi z planem", c: realSr !== null && realSr < 90 ? "var(--color-ostrzezenie)" : undefined, pct: realSr },
    { l: "Treningi dziś", v: `${dzisWyk}/${dzisPlan}`, s: "wykonane / zaplanowane", pct: dzisPlan ? (dzisWyk / dzisPlan) * 100 : null },
    { l: "Sygnały", v: String(sygnaly.length), s: "otwarte alerty", c: sygnaly.length ? "var(--color-ostrzezenie)" : undefined },
  ];

  // Tabela zespołu
  const wiersze = aktywni.map((z) => {
    const tyg = obciazenie.filter((o) => o.athlete_id === z.id && o.day >= pon);
    const w = wellness.filter((x) => x.athlete_id === z.id);
    const ost = w.at(-1);
    const hrvOst = [...w].reverse().find((x) => x.hrv !== null);
    const hrv28 = w.filter((x) => x.hrv !== null && hrvOst && x.day < hrvOst.day && x.day >= dodajDni(hrvOst.day, -28)).map((x) => x.hrv!);
    const hrvNorma = hrv28.length >= 7 ? hrv28.reduce((a, b) => a + b, 0) / hrv28.length : null;
    const hrvOdch = hrvOst?.hrv && hrvNorma ? ((hrvOst.hrv - hrvNorma) / hrvNorma) * 100 : null;
    const tr = treningi.filter((t) => t.athlete_id === z.id);
    const realTyg = tr.filter((t) => t.day >= pon && t.realization_pct !== null).map((t) => t.realization_pct!);
    return {
      z,
      ostatni: tr[0],
      tssWyk: tyg.reduce((s, o) => s + (o.actual_load ?? 0), 0),
      tssPlan: tyg.reduce((s, o) => s + (o.planned_load ?? 0), 0),
      ctl: w.map((x) => x.ctl),
      tsb: ost?.ctl !== null && ost?.ctl !== undefined && ost.atl !== null ? ost.ctl - ost.atl : null,
      real: realTyg.length ? realTyg.reduce((a, b) => a + b, 0) / realTyg.length : null,
      hrvOdch,
      alerty: sygnaly.filter((a) => a.athlete_id === z.id).length,
    };
  });

  // Obciążenie zespołu – 8 tygodni
  const tygodnie = Array.from({ length: 8 }, (_, i) => dodajDni(od8, i * 7));
  const slupki = tygodnie.map((t) => {
    const w = obciazenie.filter((o) => o.day >= t && o.day <= dodajDni(t, 6));
    return {
      etykieta: `T${numerTygodnia(t)}`,
      wyk: w.reduce((s, o) => s + (o.actual_load ?? 0), 0) || null,
      plan: w.reduce((s, o) => s + (o.planned_load ?? 0), 0) || null,
      dzis: t === pon,
    };
  });

  const data = `${DNI[new Date(dzis + "T12:00:00Z").getUTCDay()]} ${dataPL(dzis, { day: "2-digit", month: "2-digit" })} · tydzień ${numerTygodnia(dzis)}`;

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-2">
        <header className="relative flex flex-col justify-between gap-3 overflow-hidden hero p-[30px] md:min-h-[200px] md:gap-6 text-white">
          <div className="relative flex flex-col gap-2">
            <span className="text-[13px] text-blekit-jasny">{data}</span>
            <h1 className="m-0 text-[34px] leading-[1.1] font-extrabold tracking-[-0.03em]">Dzień dobry{profil.first_name ? `, ${profil.first_name}` : ""}</h1>
            <span className="text-[15px] text-blekit-jasny">
              {sygnaly.length ? `Sygnały do sprawdzenia: ${sygnaly.length}` : "Brak otwartych sygnałów"}
            </span>
          </div>
          <div className="relative flex flex-wrap gap-2.5">
            <Link href="/trener/zawodnicy#zapros" className="przycisk">
              Zaproś zawodników
            </Link>
            <Link href="/trener/ustawienia" className="przycisk-jasny">
              intervals.icu i ustawienia
            </Link>
          </div>
        </header>

        <section aria-label="Podsumowanie" className="grid grid-cols-2 gap-4">
          {kpi.map((k, i) => (
            <div key={k.l} className={`kafel kafel-${(i % 4) + 1} flex items-center justify-between gap-3 rounded-lg p-3 shadow-karta md:p-5`}>
              <div className="flex min-w-0 flex-col gap-1">
                <span className="etykieta">{k.l}</span>
                <span className="font-mono text-[30px] leading-none font-bold" style={k.c ? { color: k.c } : undefined}>
                  {k.v}
                </span>
                <span className="text-xs text-szary">{k.s}</span>
              </div>
              {"pct" in k && k.pct != null && (
                <span className="hidden sm:inline-grid">
                  <Pierscien pct={k.pct} rozmiar={56} grubosc={6} kolor={k.c ? "var(--color-ostrzezenie-jasny)" : undefined} />
                </span>
              )}
            </div>
          ))}
        </section>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <section className="karta flex min-w-0 flex-[999_1_620px] flex-col gap-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="naglowek">Zespół</h2>
            <Link href="/trener/zawodnicy" className="text-sm font-semibold">
              Wszyscy ({lista.length})
            </Link>
          </div>
          {wiersze.length === 0 ? (
            <p className="m-0 text-sm text-szary">Brak aktywnych zawodników.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-[13px] text-szary">
                    <th className="border-b border-ramka p-2 font-medium">Zawodnik</th>
                    <th className="border-b border-ramka p-2 font-medium">Ostatni trening</th>
                    {naPulpicie("training_load") && <th className="border-b border-ramka p-2 text-right font-medium">TSS tyg. wyk./plan</th>}
                    {naPulpicie("ctl") && <th className="border-b border-ramka p-2 font-medium">CTL 6 tyg.</th>}
                    {naPulpicie("tsb") && <th className="border-b border-ramka p-2 text-right font-medium">TSB</th>}
                    {naPulpicie("realization") && <th className="border-b border-ramka p-2 font-medium">Realizacja</th>}
                    {naPulpicie("hrv") && <th className="border-b border-ramka p-2 text-right font-medium">HRV vs norma</th>}
                  </tr>
                </thead>
                <tbody>
                  {wiersze.map((r) => (
                    <tr key={r.z.id} className="border-b border-linia">
                      <td className="px-2 py-[11px]">
                        <Link href={`/trener/raport/${r.z.id}`} className="flex items-center gap-2.5 font-bold text-atrament no-underline">
                          <span className="relative flex size-9 items-center justify-center rounded-full bg-blekit text-xs text-glowny">
                            {inicjaly(r.z)}
                            {r.alerty ? <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-ostrzezenie-jasny" aria-label={`${r.alerty} alertów`} /> : null}
                          </span>
                          {imieNazwisko(r.z)}
                        </Link>
                      </td>
                      <td className="px-2 py-[11px] text-[13px] text-szary">
                        {r.ostatni ? `${NAZWA_SPORTU[rodzajSportu(r.ostatni.sport)]} · ${r.ostatni.name ?? ""} · ${dataPL(r.ostatni.day)}` : "—"}
                      </td>
                      {naPulpicie("training_load") && (
                        <td className="px-2 py-[11px] text-right font-mono text-[13px]">
                          <span className="font-semibold">{liczbaPL(r.tssWyk)}</span>
                          <span className="text-szary"> / {liczbaPL(r.tssPlan)}</span>
                        </td>
                      )}
                      {naPulpicie("ctl") && (
                        <td className="px-2 py-[11px]">
                          <Sparkline wartosci={r.ctl} />
                        </td>
                      )}
                      {naPulpicie("tsb") && (
                        <td className="px-2 py-[11px] text-right font-mono font-medium" style={{ color: r.tsb !== null && r.tsb < -25 ? "var(--color-ostrzezenie)" : r.tsb !== null && r.tsb > 5 ? "var(--color-ok)" : undefined }}>
                          {r.tsb !== null ? `${r.tsb > 0 ? "+" : ""}${liczbaPL(r.tsb)}` : "—"}
                        </td>
                      )}
                      {naPulpicie("realization") && (
                        <td className="px-2 py-[11px]">
                          <span className="flex items-center gap-2">
                            <span className="block h-1.5 w-[54px] rounded-sm bg-wybrany">
                              <span className="block h-1.5 rounded-sm" style={{ width: `${Math.min(100, r.real ?? 0)}%`, background: kolorRealizacji(r.real) }} />
                            </span>
                            <span className="font-mono text-[13px]">{procent(r.real)}</span>
                          </span>
                        </td>
                      )}
                      {naPulpicie("hrv") && (
                        <td className="px-2 py-[11px] text-right font-mono text-[13px]" style={{ color: r.hrvOdch !== null && r.hrvOdch < -10 ? "var(--color-ostrzezenie)" : undefined }}>
                          {r.hrvOdch !== null ? `${r.hrvOdch > 0 ? "+" : ""}${liczbaPL(r.hrvOdch)}%` : "—"}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="flex max-w-[380px] flex-[1_1_300px] flex-col gap-5">
          <section className="karta flex flex-col">
            <div className="flex items-baseline justify-between pb-2.5">
              <h2 className="naglowek">Sygnały</h2>
              <Link href="/trener/ustawienia/alerty" className="text-[13px] font-semibold">
                Ustaw progi
              </Link>
            </div>
            {sygnaly.length === 0 ? (
              <p className="m-0 text-sm text-szary">Brak otwartych alertów.</p>
            ) : (
              <ul className="m-0 flex max-h-[560px] list-none flex-col overflow-y-auto p-0">
                {sygnaly.map((a) => (
                  <li key={a.id} className="grid grid-cols-[4px_1fr_auto] gap-3 border-t border-linia py-3">
                    <span className={`rounded-sm ${a.severity === "warn" ? "bg-ostrzezenie-jasny" : "bg-akcent"}`} />
                    <Link
                      href={`/trener/raport/${a.athlete_id}${a.activity_id ? `?tryb=trening&a=${a.activity_id}` : `?tryb=tydzien&w=${a.day}`}`}
                      className="flex flex-col gap-0.5 text-atrament no-underline"
                    >
                      <span className={`text-[13px] font-semibold ${a.severity === "warn" ? "text-ostrzezenie" : "text-glowny"}`}>
                        {a.title}
                      </span>
                      <span className="text-sm font-bold">{nazwa.get(a.athlete_id)}</span>
                      <span className="text-[13px] text-szary">
                        {a.detail} · {dataPL(a.day)}
                      </span>
                    </Link>
                    <form action={zamknijAlert}>
                      <input type="hidden" name="id" value={a.id} />
                      <button type="submit" aria-label="Zamknij alert" title="Zamknij alert" className="flex size-11 items-center justify-center rounded-md text-szary hover:bg-tlo hover:text-atrament">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                          <path d="M5 12l5 5L20 7" />
                        </svg>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="karta flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between">
              <h2 className="m-0 text-lg font-extrabold">Obciążenie zespołu</h2>
              <span className="etykieta">TSS na tydzień</span>
            </div>
            <SlupkiPlanWykonanie dane={slupki} opis="Tygodniowy TSS zespołu: wykonany i planowany, 8 tygodni" />
            <LegendaPlanWykonanie />
          </section>
        </aside>
      </div>
    </>
  );
}
