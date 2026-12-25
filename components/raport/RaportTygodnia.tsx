import Link from "next/link";
import { LegendaPlanWykonanie, PasekStref, SlupkiPlanWykonanie, WykresPMC } from "@/components/wykresy";
import { Kafel, ListaAlertow } from "./RaportTreningu";
import { czasGodz, liczbaPL, NAZWA_SPORTU, procent, rodzajSportu, SKALA_WELLNESS, czas, type RodzajSportu } from "@/lib/format-sport";
import { dataPL, dniTygodnia, krotkiDzien } from "@/lib/daty";
import { strefy, type daneTygodnia } from "@/lib/raporty";

type Dane = Awaited<ReturnType<typeof daneTygodnia>>;

const sred = (t: (number | null | undefined)[]) => {
  const ok = t.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
};
const suma = (t: (number | null | undefined)[]) => t.reduce<number>((a, b) => a + (typeof b === "number" ? b : 0), 0);

export function RaportTygodnia({ d, widoczny, hrefTreningu }: { d: Dane; widoczny: (k: string) => boolean; hrefTreningu: (id: string) => string }) {
  const dni = dniTygodnia(d.pon);
  const planDoDzis = d.plan.filter((p) => p.day <= d.doDnia);
  const wykonaneDoDzis = planDoDzis.filter((p) => p.paired_activity_id || p.silownia || d.aktywnosci.some((a) => a.plan_id === p.id));
  const wykonaneCalosc = d.plan.filter((p) => p.paired_activity_id || p.silownia || d.aktywnosci.some((a) => a.plan_id === p.id));

  const realizacje = d.aktywnosci.map((a) => a.realization_pct);
  const interwaly = d.aktywnosci.map((a) => a.intervals_ok_pct);
  const bezNagrania = d.plan.flatMap((p) => (p.silownia && !p.silownia.nagranie ? [p.silownia] : [])); // czas i TSS z planu
  const tssWyk = suma([...d.aktywnosci.map((a) => a.training_load), ...bezNagrania.map((s) => s.tss)]);
  const tssPlan = suma(d.plan.map((p) => p.training_load));
  const tssPlanDoDzis = suma(planDoDzis.map((p) => p.training_load));
  const czasWyk = suma([...d.aktywnosci.map((a) => a.moving_time), ...bezNagrania.map((s) => s.czas)]);
  const czasPlan = suma(d.plan.map((p) => p.moving_time));

  // Czas w zakresach (ważony czasem treningów z planem)
  const zPlanem = d.aktywnosci.filter((a) => a.realization_pct !== null && a.moving_time);
  const czasWZakresie = zPlanem.length
    ? suma(zPlanem.map((a) => (a.realization_pct! / 100) * a.moving_time!)) / suma(zPlanem.map((a) => a.moving_time))
    : null;

  const sporty = new Map<RodzajSportu, { n: number; s: number; tss: number }>();
  for (const a of d.aktywnosci) {
    const r = rodzajSportu(a.sport);
    const v = sporty.get(r) ?? { n: 0, s: 0, tss: 0 };
    sporty.set(r, { n: v.n + 1, s: v.s + (a.moving_time ?? 0), tss: v.tss + (a.training_load ?? 0) });
  }
  for (const x of bezNagrania) {
    const v = sporty.get("silownia") ?? { n: 0, s: 0, tss: 0 };
    sporty.set("silownia", { n: v.n + 1, s: v.s + (x.czas ?? 0), tss: v.tss + (x.tss ?? 0) });
  }
  const strefyMocy = d.aktywnosci.reduce<number[]>((acc, a) => {
    strefy(a.power_zone_times).forEach((s, i) => (acc[i] = (acc[i] ?? 0) + s));
    return acc;
  }, []);
  const strefyTetna = d.aktywnosci.reduce<number[]>((acc, a) => {
    strefy(a.hr_zone_times).forEach((s, i) => (acc[i] = (acc[i] ?? 0) + s));
    return acc;
  }, []);

  return (
    <>
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4 hero p-6 text-white">
          <span className="text-[13px] text-blekit-jasny first-letter:uppercase">
            {dataPL(d.pon)} – {dataPL(d.biezacy ? d.doDnia : d.nd)} {d.biezacy ? "· tydzień do dziś" : ""}
          </span>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {widoczny("week_completion") && (
              <div className="rounded-2xl bg-white/10 p-3">
                <span className="block text-[11px] text-blekit-jasny">Wykonanie do dziś</span>
                <span className="text-2xl font-extrabold">{planDoDzis.length ? procent((wykonaneDoDzis.length / planDoDzis.length) * 100) : "—"}</span>
                <span className="block text-[11px] text-blekit-jasny">
                  {wykonaneDoDzis.length}/{planDoDzis.length} treningów
                </span>
              </div>
            )}
            {widoczny("week_completion") && (
              <div className="rounded-2xl bg-white/10 p-3">
                <span className="block text-[11px] text-blekit-jasny">Cały tydzień</span>
                <span className="text-2xl font-extrabold">{d.plan.length ? procent((wykonaneCalosc.length / d.plan.length) * 100) : "—"}</span>
                <span className="block text-[11px] text-blekit-jasny">
                  {wykonaneCalosc.length}/{d.plan.length} treningów
                </span>
              </div>
            )}
            {widoczny("interval_realization") && (
              <div className="rounded-2xl bg-white/10 p-3">
                <span className="block text-[11px] text-blekit-jasny">Realizacja interwałów</span>
                <span className="text-2xl font-extrabold">{procent(sred(interwaly))}</span>
              </div>
            )}
            {widoczny("realization") && (
              <div className="rounded-2xl bg-white/10 p-3">
                <span className="block text-[11px] text-blekit-jasny">Czas w zakresach</span>
                <span className="text-2xl font-extrabold">{procent(czasWZakresie)}</span>
                <span className="block text-[11px] text-blekit-jasny">śr. realizacja {procent(sred(realizacje))}</span>
              </div>
            )}
          </div>
        </div>
        <div className="karta flex flex-col gap-2">
          <h2 className="naglowek text-lg">Alerty tygodnia</h2>
          <ListaAlertow alerty={d.alerty} pusty="Brak alertów w tym tygodniu." />
        </div>
      </section>

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek">Suma tygodnia</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Kafel etykieta="TSS wyk. / plan" wartosc={`${liczbaPL(tssWyk)} / ${liczbaPL(tssPlan)}`} pod={d.biezacy ? `plan do dziś: ${liczbaPL(tssPlanDoDzis)}` : undefined} />
          <Kafel etykieta="Czas wyk. / plan" wartosc={`${czasGodz(czasWyk)}`} pod={`plan: ${czasGodz(czasPlan)}`} />
          <Kafel etykieta="Treningi" wartosc={String(d.aktywnosci.length + bezNagrania.length)} pod={`zaplanowane: ${d.plan.length}`} />
          <Kafel etykieta="Fitness (CTL)" wartosc={liczbaPL(d.pmc.at(-1)?.ctl ?? null)} pod={`forma (TSB): ${liczbaPL(d.pmc.at(-1) && d.pmc.at(-1)!.ctl !== null && d.pmc.at(-1)!.atl !== null ? d.pmc.at(-1)!.ctl! - d.pmc.at(-1)!.atl! : null)}`} />
        </div>
        <h3 className="m-0 mt-2 text-sm font-bold">TSS dzień po dniu</h3>
        <SlupkiPlanWykonanie
          opis="TSS wykonany i planowany w kolejnych dniach tygodnia"
          dane={dni.map((dz) => ({
            etykieta: krotkiDzien(dz),
            wyk: suma([...d.aktywnosci.filter((a) => a.day === dz).map((a) => a.training_load), ...bezNagrania.filter((s) => s.day === dz).map((s) => s.tss)]) || null,
            plan: suma(d.plan.filter((p) => p.day === dz).map((p) => p.training_load)) || null,
            dzis: dz === d.doDnia && d.biezacy,
          }))}
        />
        <LegendaPlanWykonanie />
      </section>

      {widoczny("plan_vs_actual") && (
        <section className="karta flex flex-col gap-3">
          <h2 className="naglowek">Plan vs wykonanie</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-[13px] text-szary">
                  <th className="border-b border-ramka p-2 font-medium">Dzień</th>
                  <th className="border-b border-ramka p-2 font-medium">Plan</th>
                  <th className="border-b border-ramka p-2 font-medium">Wykonanie</th>
                  <th className="border-b border-ramka p-2 text-right font-medium">TSS</th>
                  <th className="border-b border-ramka p-2 text-right font-medium">Czas</th>
                  <th className="border-b border-ramka p-2 text-right font-medium">Realizacja</th>
                </tr>
              </thead>
              <tbody>
                {dni.map((dz) => {
                  const plany = d.plan.filter((p) => p.day === dz);
                  const akt = d.aktywnosci.filter((a) => a.day === dz);
                  const wiersze = Math.max(plany.length, akt.length);
                  if (!wiersze) return null;
                  return Array.from({ length: wiersze }, (_, i) => {
                    const p = plany[i];
                    const sil = p?.silownia && !p.silownia.nagranie ? p.silownia : null;
                    const a = akt.find((x) => p && x.plan_id === p.id) ?? (sil ? undefined : akt[i]);
                    const pominiety = p && !a && !sil && dz < d.doDnia;
                    return (
                      <tr key={`${dz}-${i}`} className="border-b border-linia">
                        <td className="p-2 font-mono text-xs">{i === 0 ? `${krotkiDzien(dz)} ${dataPL(dz)}` : ""}</td>
                        <td className="p-2">{p?.name ?? <span className="text-szary">—</span>}</td>
                        <td className="p-2">
                          {a ? (
                            <Link href={hrefTreningu(a.id)} className="font-semibold">
                              {a.name ?? NAZWA_SPORTU[rodzajSportu(a.sport)]}
                            </Link>
                          ) : sil ? (
                            <span title="Zapisany w aplikacji, bez nagrania z zegarka. Czas i TSS są z planu.">
                              zrobiony · serie {sil.serie}
                              {sil.zPlanu ? `/${sil.zPlanu}` : ""}
                            </span>
                          ) : pominiety ? (
                            <span className="font-semibold text-ostrzezenie">pominięty</span>
                          ) : (
                            <span className="text-szary">—</span>
                          )}
                        </td>
                        <td className="p-2 text-right font-mono">
                          {liczbaPL(a?.training_load ?? sil?.tss ?? null)}
                          <span className="text-szary"> / {liczbaPL(p?.training_load ?? null)}</span>
                        </td>
                        <td className="p-2 text-right font-mono">
                          {czas(a?.moving_time ?? sil?.czas ?? null)}
                          <span className="text-szary"> / {czas(p?.moving_time ?? null)}</span>
                        </td>
                        <td className="p-2 text-right font-mono">{procent(a?.realization_pct ?? null)}</td>
                      </tr>
                    );
                  });
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="karta flex flex-col gap-3">
          <h2 className="naglowek">Sporty</h2>
          {sporty.size ? (
            <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
              {[...sporty].map(([r, v]) => (
                <li key={r} className="flex justify-between rounded-2xl bg-tlo-pole px-4 py-2.5">
                  <span className="font-semibold">{NAZWA_SPORTU[r]}</span>
                  <span className="font-mono text-szary">
                    {v.n}× · {czasGodz(v.s)} · TSS {liczbaPL(v.tss)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-sm text-szary">Brak treningów.</p>
          )}
          {widoczny("power_zones") && strefyMocy.length ? (
            <div className="flex flex-col gap-1.5">
              <span className="etykieta">Strefy mocy</span>
              <PasekStref sekundy={strefyMocy} opis="Czas w strefach mocy w tygodniu" />
            </div>
          ) : null}
          {widoczny("hr_zones") && strefyTetna.length ? (
            <div className="flex flex-col gap-1.5">
              <span className="etykieta">Strefy tętna</span>
              <PasekStref sekundy={strefyTetna} opis="Czas w strefach tętna w tygodniu" />
            </div>
          ) : null}
        </div>

        <div className="karta flex flex-col gap-3">
          <h2 className="naglowek">Wellness</h2>
          {d.wellness.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-[13px] text-szary">
                    <th className="border-b border-ramka p-2 font-medium">Dzień</th>
                    {widoczny("hrv") && <th className="border-b border-ramka p-2 text-right font-medium">HRV</th>}
                    {widoczny("resting_hr") && <th className="border-b border-ramka p-2 text-right font-medium">HR sp.</th>}
                    {widoczny("sleep") && <th className="border-b border-ramka p-2 text-right font-medium">Sen</th>}
                    {widoczny("weight") && <th className="border-b border-ramka p-2 text-right font-medium">Waga</th>}
                    {widoczny("fatigue") && <th className="border-b border-ramka p-2 font-medium">Zmęczenie</th>}
                  </tr>
                </thead>
                <tbody>
                  {d.wellness.map((w) => (
                    <tr key={w.day} className="border-b border-linia">
                      <td className="p-2 font-mono text-xs">
                        {krotkiDzien(w.day)} {dataPL(w.day)}
                      </td>
                      {widoczny("hrv") && <td className="p-2 text-right font-mono">{liczbaPL(w.hrv as number | null)}</td>}
                      {widoczny("resting_hr") && <td className="p-2 text-right font-mono">{liczbaPL(w.resting_hr as number | null)}</td>}
                      {widoczny("sleep") && <td className="p-2 text-right font-mono">{w.sleep_secs ? czasGodz(w.sleep_secs as number) : "—"}</td>}
                      {widoczny("weight") && <td className="p-2 text-right font-mono">{liczbaPL(w.weight as number | null, 1)}</td>}
                      {widoczny("fatigue") && <td className="p-2 text-xs">{typeof w.fatigue === "number" ? SKALA_WELLNESS.fatigue[w.fatigue] : "—"}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="m-0 text-sm text-szary">Brak danych wellness w tym tygodniu.</p>
          )}
        </div>
      </section>

      {widoczny("ctl") && (
        <section className="karta flex flex-col gap-3">
          <h2 className="naglowek">Forma – ostatnie 90 dni</h2>
          <WykresPMC punkty={d.pmc.map((p) => ({ dzien: p.day, ctl: p.ctl, atl: p.atl }))} />
        </section>
      )}
    </>
  );
}
