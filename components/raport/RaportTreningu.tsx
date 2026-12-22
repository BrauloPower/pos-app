import { PasekStref, WykresPrzebiegu } from "@/components/wykresy";
import {
  czas,
  dystans,
  kolorRealizacji,
  liczbaPL,
  NAZWA_SPORTU,
  procent,
  rodzajSportu,
  SKALA_WELLNESS,
  tempo,
  tempoLubPredkosc,
  FAZA_CYKLU,
  ODCZUCIA,
} from "@/lib/format-sport";
import { dataPL } from "@/lib/daty";
import type { Ocena } from "@/lib/ocena";
import { pasmaPlanu, strefy, type AlertRaportu, type Aktywnosc, type Plan, type Wellness } from "@/lib/raporty";

type Widoczny = (klucz: string) => boolean;

export function Kafel({ etykieta, wartosc, pod, kolor }: { etykieta: string; wartosc: string; pod?: string; kolor?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-2xl bg-tlo-pole p-2.5 md:gap-1 md:rounded-3xl md:p-4">
      <span className="etykieta">{etykieta}</span>
      <span className="font-mono text-lg font-medium md:text-2xl" style={kolor ? { color: kolor } : undefined}>
        {wartosc}
      </span>
      {pod ? <span className="text-xs text-szary">{pod}</span> : null}
    </div>
  );
}

export function ListaAlertow({ alerty, pusty }: { alerty: AlertRaportu[]; pusty?: string }) {
  if (!alerty.length) return pusty ? <p className="m-0 text-sm text-ok">{pusty}</p> : null;
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {alerty.map((a) => (
        <li key={a.id} className="grid grid-cols-[4px_1fr] gap-3 border-t border-linia py-2.5 first:border-t-0">
          <span className={`rounded-sm ${a.severity === "warn" ? "bg-ostrzezenie-jasny" : "bg-akcent"}`} />
          <span className="flex flex-col gap-0.5">
            <span className={`text-[13px] font-semibold ${a.severity === "warn" ? "text-ostrzezenie" : "text-glowny"}`}>
              {a.title}
              {a.resolved_at ? " · zamknięty" : ""}
            </span>
            <span className="text-sm text-szary">{a.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function jednostkaCelu(rodzaj: string, wart: number, sport: string | null): string {
  if (rodzaj === "power") return `${Math.round(wart)} W`;
  if (rodzaj === "hr") return `${Math.round(wart)} bpm`;
  return tempoLubPredkosc(wart, sport);
}

export function RaportTreningu({
  akt,
  plan,
  przebiegi,
  alerty,
  wellnessDnia,
  ocena,
  widoczny,
  progInterwalu,
  dla,
}: {
  akt: Aktywnosc;
  plan: Plan | null;
  przebiegi: Record<string, (number | null)[]> | null;
  alerty: AlertRaportu[];
  wellnessDnia: Wellness | null;
  ocena?: Ocena | null; // ocena zawodnika z aplikacji (w raporcie trenera)
  widoczny: Widoczny;
  progInterwalu: number;
  dla: "trener" | "zawodnik";
}) {
  const sport = rodzajSportu(akt.sport);
  const plywanie = sport === "plywanie";
  const maMoc = akt.avg_watts !== null && akt.avg_watts > 0;
  const pasma = pasmaPlanu(plan, akt, progInterwalu);
  const celWMocy = pasma.some((p) => p.rodzaj === "power");
  const glowna = maMoc && (celWMocy || sport === "rower") ? przebiegi?.watts ?? null : przebiegi?.velocity_smooth ?? null;
  const etykietaGlownej = glowna === przebiegi?.watts ? "Moc" : sport === "rower" ? "Prędkość" : "Tempo";
  const pasmaWykresu = pasma.filter((p) => (glowna === przebiegi?.watts ? p.rodzaj === "power" : p.rodzaj === "pace"));

  const odchylenie = (wyk: number | null, pl: number | null) => (wyk !== null && pl ? ((wyk - pl) / pl) * 100 : null);
  const tssOdch = odchylenie(akt.training_load, plan?.training_load ?? null);
  const czasOdch = odchylenie(akt.moving_time, plan?.moving_time ?? null);

  const kafle: { k: string; e: string; w: string; p?: string }[] = [
    { k: "moving_time", e: "Czas", w: czas(akt.moving_time) },
    { k: "distance", e: "Dystans", w: dystans(akt.distance, plywanie) },
    { k: "training_load", e: "TSS / Load", w: liczbaPL(akt.training_load) },
    { k: "intensity", e: "IF", w: akt.intensity ? liczbaPL(akt.intensity / 100, 2) : "—" },
    ...(maMoc
      ? [
          { k: "avg_watts", e: "Śr. moc", w: `${liczbaPL(akt.avg_watts)} W` },
          { k: "np_watts", e: "NP", w: `${liczbaPL(akt.np_watts)} W` },
          { k: "max_watts", e: "Moc maks.", w: `${liczbaPL(akt.max_watts)} W` },
          { k: "ftp", e: "FTP / eFTP", w: `${liczbaPL(akt.ftp)} / ${liczbaPL(akt.eftp)}` },
          { k: "variability_index", e: "VI", w: liczbaPL(akt.variability_index, 2) },
          { k: "kj_above_ftp", e: "Praca > FTP", w: `${liczbaPL(akt.kj_above_ftp)} kJ` },
        ]
      : []),
    { k: "kj", e: "Praca", w: akt.kj ? `${liczbaPL(akt.kj)} kJ` : `${liczbaPL(akt.calories)} kcal` },
    { k: "hr", e: "Tętno śr. / maks.", w: `${liczbaPL(akt.avg_hr)} / ${liczbaPL(akt.max_hr)}` },
    ...(sport === "bieg"
      ? [
          { k: "pace", e: "Tempo", w: tempo(akt.avg_speed) },
          { k: "gap", e: "GAP", w: tempo(akt.gap_speed) },
          { k: "stride", e: "Długość kroku", w: akt.avg_stride ? `${liczbaPL(akt.avg_stride, 2)} m` : "—" },
        ]
      : []),
    ...(plywanie ? [{ k: "swim_pace", e: "Tempo /100 m", w: tempo(akt.avg_speed, true) }] : []),
    ...(sport === "rower" ? [{ k: "elevation_gain", e: "Przewyższenie", w: akt.elevation_gain ? `${liczbaPL(akt.elevation_gain)} m` : "—" }] : []),
    { k: "cadence", e: "Kadencja", w: liczbaPL(akt.avg_cadence) },
    { k: "decoupling", e: "Decoupling", w: procent(akt.decoupling, 1) },
    { k: "efficiency_factor", e: "EF", w: liczbaPL(akt.efficiency_factor, 2) },
    { k: "hrrc", e: "HRRc", w: liczbaPL(akt.hrrc) },
    { k: "polarization", e: "Indeks polaryzacji", w: liczbaPL(akt.polarization, 2) },
  ].filter((x) => widoczny(x.k) && x.w !== "—" && x.w !== "— W" && x.w !== "— / —");

  const strefyMocy = strefy(akt.power_zone_times);
  const strefyTetna = strefy(akt.hr_zone_times);
  const strefyTempa = strefy(akt.pace_zone_times);
  const interwalyWyniki = akt.interval_results ?? [];
  const okrazenia = akt.intervals ?? [];

  const sekcja = (tytul: string, tresc: React.ReactNode, otwarta = true) =>
    dla === "zawodnik" ? (
      <details open={otwarta} className="karta group">
        <summary className="naglowek flex cursor-pointer list-none items-center justify-between text-lg">
          {tytul}
          <span aria-hidden="true" className="text-szary transition group-open:rotate-180">
            ⌄
          </span>
        </summary>
        <div className="mt-3 flex flex-col gap-3">{tresc}</div>
      </details>
    ) : (
      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek">{tytul}</h2>
        {tresc}
      </section>
    );

  return (
    <>
      {/* Góra raportu: realizacja i alerty */}
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="relative flex flex-col gap-4 overflow-hidden hero p-6 text-white">
          <span className="text-[13px] text-blekit-jasny first-letter:uppercase">
            {dataPL(akt.day, { weekday: "long", day: "numeric", month: "long" })} · {NAZWA_SPORTU[sport]}
          </span>
          <h1 className="m-0 text-[28px] leading-tight font-extrabold tracking-[-0.03em]">{akt.name ?? "Trening"}</h1>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {widoczny("realization") && (
              <div className="rounded-2xl bg-white/10 p-3">
                <span className="block text-[11px] text-blekit-jasny">Realizacja treningu</span>
                <span className="text-2xl font-extrabold">{procent(akt.realization_pct)}</span>
              </div>
            )}
            {widoczny("interval_realization") && (
              <div className="rounded-2xl bg-white/10 p-3">
                <span className="block text-[11px] text-blekit-jasny">Interwały w zakresie</span>
                <span className="text-2xl font-extrabold">{procent(akt.intervals_ok_pct)}</span>
              </div>
            )}
            {widoczny("training_load") && (
              <div className="rounded-2xl bg-white/10 p-3">
                <span className="block text-[11px] text-blekit-jasny">TSS</span>
                <span className="text-2xl font-extrabold">{liczbaPL(akt.training_load)}</span>
              </div>
            )}
          </div>
          {!plan ? <span className="text-sm text-blekit-jasny">Brak planu na ten trening – realizacji nie liczymy.</span> : null}
        </div>
        <div className="karta flex flex-col gap-2">
          <h2 className="naglowek text-lg">Alerty treningu</h2>
          <ListaAlertow alerty={alerty} pusty="Brak alertów – trening zgodny z progami." />
        </div>
      </section>

      {widoczny("plan_vs_actual") && plan
        ? sekcja(
            "Plan vs wykonanie",
            <div className="grid gap-3 sm:grid-cols-3">
              <Kafel etykieta="Plan" wartosc={plan.name ?? "—"} pod={plan.description?.slice(0, 120) ?? undefined} />
              <Kafel
                etykieta="TSS wyk. / plan"
                wartosc={`${liczbaPL(akt.training_load)} / ${liczbaPL(plan.training_load)}`}
                pod={tssOdch !== null ? `${tssOdch > 0 ? "+" : ""}${liczbaPL(tssOdch)}%` : undefined}
                kolor={tssOdch !== null && Math.abs(tssOdch) > 10 ? "var(--color-ostrzezenie)" : undefined}
              />
              <Kafel
                etykieta="Czas wyk. / plan"
                wartosc={`${czas(akt.moving_time)} / ${czas(plan.moving_time)}`}
                pod={czasOdch !== null ? `${czasOdch > 0 ? "+" : ""}${liczbaPL(czasOdch)}%` : undefined}
                kolor={czasOdch !== null && Math.abs(czasOdch) > 10 ? "var(--color-ostrzezenie)" : undefined}
              />
            </div>
          )
        : null}

      {sekcja(
        "Najważniejsze liczby",
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {kafle.map((k) => (
            <Kafel key={k.e} etykieta={k.e} wartosc={k.w} pod={k.p} />
          ))}
        </div>
      )}

      {widoczny("chart") && przebiegi && (glowna || przebiegi.heartrate)
        ? sekcja(
            "Przebieg treningu",
            <WykresPrzebiegu
              czasy={przebiegi.time ?? []}
              glowna={glowna}
              tetno={przebiegi.heartrate ?? null}
              pasma={pasmaWykresu}
              etykietaGlownej={etykietaGlownej}
            />
          )
        : null}

      {widoczny("interval_realization") && interwalyWyniki.length
        ? sekcja(
            "Interwały i plan",
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-[13px] text-szary">
                    <th className="border-b border-ramka p-2 font-medium">Nr</th>
                    <th className="border-b border-ramka p-2 font-medium">Czas</th>
                    <th className="border-b border-ramka p-2 font-medium">Cel</th>
                    <th className="border-b border-ramka p-2 text-right font-medium">Średnio</th>
                    <th className="border-b border-ramka p-2 font-medium">W zakresie</th>
                  </tr>
                </thead>
                <tbody>
                  {interwalyWyniki.map((i) => (
                    <tr key={i.n} className={`border-b border-linia ${i.roboczy ? "font-semibold" : "text-szary"}`}>
                      <td className="p-2 font-mono">{i.n}</td>
                      <td className="p-2 font-mono">{czas(i.sekundy)}</td>
                      <td className="p-2 font-mono text-xs">
                        {i.cel ? `${jednostkaCelu(i.cel.rodzaj, i.cel.od, akt.sport)} – ${jednostkaCelu(i.cel.rodzaj, i.cel.do, akt.sport)}` : "—"}
                      </td>
                      <td className="p-2 text-right font-mono">{i.cel && i.srednia !== null ? jednostkaCelu(i.cel.rodzaj, i.srednia, akt.sport) : "—"}</td>
                      <td className="p-2">
                        <span className="flex items-center gap-2">
                          <span className="block h-1.5 w-14 rounded-sm bg-wybrany">
                            <span
                              className="block h-1.5 rounded-sm"
                              style={{ width: `${Math.min(100, i.w_zakresie_pct ?? 0)}%`, background: kolorRealizacji(i.w_zakresie_pct === null ? null : i.w_zakresie_pct >= progInterwalu ? 100 : 0) }}
                            />
                          </span>
                          <span className="font-mono text-[13px]">{procent(i.w_zakresie_pct)}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 mb-0 text-xs text-szary">
                Pogrubione – interwały robocze (liczone do realizacji interwałów). Realizacja = % czasu w zakresie celu.
              </p>
            </div>
          )
        : null}

      {widoczny("intervals_table") && okrazenia.length && !interwalyWyniki.length
        ? sekcja(
            "Tabela interwałów",
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-[13px] text-szary">
                    <th className="border-b border-ramka p-2 font-medium">Nr</th>
                    <th className="border-b border-ramka p-2 font-medium">Czas</th>
                    <th className="border-b border-ramka p-2 text-right font-medium">{maMoc ? "Moc" : "Tempo"}</th>
                    <th className="border-b border-ramka p-2 text-right font-medium">Tętno</th>
                    <th className="border-b border-ramka p-2 text-right font-medium">Dryf</th>
                  </tr>
                </thead>
                <tbody>
                  {okrazenia.map((o, i) => (
                    <tr key={i} className={`border-b border-linia ${o.type === "WORK" ? "font-semibold" : "text-szary"}`}>
                      <td className="p-2 font-mono">{i + 1}</td>
                      <td className="p-2 font-mono">{czas(o.moving_time)}</td>
                      <td className="p-2 text-right font-mono">{maMoc ? `${liczbaPL(o.avg_watts)} W` : tempoLubPredkosc(o.avg_speed, akt.sport)}</td>
                      <td className="p-2 text-right font-mono">{liczbaPL(o.avg_hr)}</td>
                      <td className="p-2 text-right font-mono">{procent(o.decoupling, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        : null}

      {(widoczny("power_zones") && strefyMocy.length) || (widoczny("hr_zones") && strefyTetna.length) || (widoczny("pace_zones") && strefyTempa.length)
        ? sekcja(
            "Strefy",
            <div className="flex flex-col gap-4">
              {widoczny("power_zones") && strefyMocy.length ? (
                <div className="flex flex-col gap-1.5">
                  <span className="etykieta">Moc</span>
                  <PasekStref sekundy={strefyMocy} opis="Czas w strefach mocy" />
                </div>
              ) : null}
              {widoczny("pace_zones") && strefyTempa.length ? (
                <div className="flex flex-col gap-1.5">
                  <span className="etykieta">Tempo</span>
                  <PasekStref sekundy={strefyTempa} opis="Czas w strefach tempa" />
                </div>
              ) : null}
              {widoczny("hr_zones") && strefyTetna.length ? (
                <div className="flex flex-col gap-1.5">
                  <span className="etykieta">Tętno</span>
                  <PasekStref sekundy={strefyTetna} opis="Czas w strefach tętna" />
                </div>
              ) : null}
            </div>,
            dla === "trener"
          )
        : null}

      {(widoczny("rpe") || widoczny("feel") || widoczny("description")) && (akt.rpe || akt.feel || akt.description || ocena)
        ? sekcja(
            "Odczucia zawodnika",
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-3">
                {widoczny("feel") && ocena?.feel ? <Kafel etykieta="Samopoczucie na treningu" wartosc={`${ocena.feel}/10`} kolor={ocena.feel <= 4 ? "var(--color-ostrzezenie)" : undefined} /> : null}
                {widoczny("feel") && ocena?.fatigue ? <Kafel etykieta="Zmęczenie po treningu" wartosc={`${ocena.fatigue}/10`} kolor={ocena.fatigue >= 9 ? "var(--color-ostrzezenie)" : undefined} /> : null}
                {widoczny("rpe") && akt.rpe ? <Kafel etykieta="RPE" wartosc={`${liczbaPL(akt.rpe)}/10`} /> : null}
                {widoczny("feel") && akt.feel ? <Kafel etykieta="Samopoczucie" wartosc={ODCZUCIA[akt.feel] ?? `${liczbaPL(akt.feel)}/5`} /> : null}
              </div>
              {widoczny("description") && ocena?.comment ? <p className="m-0 text-sm font-semibold whitespace-pre-line">„{ocena.comment}”</p> : null}
              {widoczny("description") && akt.description ? <p className="m-0 text-sm whitespace-pre-line">{akt.description}</p> : null}
            </div>
          )
        : null}

      {wellnessDnia
        ? sekcja(
            dla === "zawodnik" ? "Twój dzień" : "Wellness w dniu treningu",
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {widoczny("hrv") && wellnessDnia.hrv ? <Kafel etykieta="HRV" wartosc={`${liczbaPL(wellnessDnia.hrv as number)} ms`} /> : null}
              {widoczny("resting_hr") && wellnessDnia.resting_hr ? <Kafel etykieta="Tętno spocz." wartosc={liczbaPL(wellnessDnia.resting_hr as number)} /> : null}
              {widoczny("sleep") && wellnessDnia.sleep_secs ? <Kafel etykieta="Sen" wartosc={czas(wellnessDnia.sleep_secs as number).replace(/:\d\d$/, "")} /> : null}
              {widoczny("weight") && wellnessDnia.weight ? <Kafel etykieta="Waga" wartosc={`${liczbaPL(wellnessDnia.weight as number, 1)} kg`} /> : null}
              {(["sleep_quality", "fatigue", "soreness", "stress", "mood", "motivation"] as const).map((k) =>
                widoczny(k) && typeof wellnessDnia[k] === "number" ? (
                  <Kafel key={k} etykieta={{ sleep_quality: "Jakość snu", fatigue: "Zmęczenie", soreness: "Bolesność", stress: "Stres", mood: "Nastrój", motivation: "Motywacja" }[k]} wartosc={SKALA_WELLNESS[k][wellnessDnia[k] as number] ?? String(wellnessDnia[k])} />
                ) : null
              )}
              {widoczny("menstrual_phase") && wellnessDnia.menstrual_phase ? (
                <Kafel etykieta="Faza cyklu" wartosc={FAZA_CYKLU[wellnessDnia.menstrual_phase as string] ?? String(wellnessDnia.menstrual_phase)} />
              ) : null}
            </div>,
            false
          )
        : null}
    </>
  );
}
