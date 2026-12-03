import Link from "next/link";
import { requireOnboarded, inicjaly } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { pobierzWskazniki } from "@/lib/wskazniki";
import { Logo } from "@/components/Logo";
import { dataPL, dodajDni, dzisiaj } from "@/lib/daty";
import { czas, liczbaPL, NAZWA_SPORTU, procent, rodzajSportu, tempoLubPredkosc } from "@/lib/format-sport";

const KOLOR_SPORTU: Record<string, [string, string]> = {
  rower: ["#DDF2FB", "#0A5A8F"],
  bieg: ["#FDEBDD", "#954006"],
  plywanie: ["#E0F2EF", "#17663E"],
  silownia: ["#EEF3F7", "#0A2A42"],
  inne: ["#EEF3F7", "#4C6578"],
};

export default async function StartZawodnika() {
  const ja = await requireOnboarded("athlete");
  const { company } = await getAppSettings();
  const supabase = await createClient();
  const widocznosc = await pobierzWskazniki();
  const widoczny = (k: string) => widocznosc(k, "athlete");
  const dzis = dzisiaj();
  const jutro = dodajDni(dzis, 1);

  const [{ data: ostatni }, { data: plan }, { data: forma }, { data: ap }] = await Promise.all([
    supabase.from("activities").select("*").eq("athlete_id", ja.id).order("start_local", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("planned_workouts").select("id, day, name, sport, moving_time, training_load").eq("athlete_id", ja.id).in("day", [dzis, jutro]).order("day"),
    supabase.from("wellness").select("day, ctl").eq("athlete_id", ja.id).gte("day", dodajDni(dzis, -42)).order("day"),
    supabase.from("athlete_profiles").select("intervals_athlete_id").eq("athlete_id", ja.id).maybeSingle(),
  ]);

  const nazwaDnia = new Date().toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Warsaw" });
  const ctl = (forma ?? []).map((f) => f.ctl as number | null).filter((v): v is number => v !== null);
  const ctlTeraz = ctl.at(-1) ?? null;
  const ctlZmiana = ctl.length > 1 && ctlTeraz !== null ? ctlTeraz - ctl[0] : null;
  const dzisPlan = (plan ?? []).filter((p) => p.day === dzis);
  const jutroPlan = (plan ?? []).filter((p) => p.day === jutro);

  const statystyki = ostatni
    ? [
        widoczny("realization") && ostatni.realization_pct !== null ? { l: "Realizacja", v: procent(ostatni.realization_pct as number) } : null,
        widoczny("training_load") ? { l: "TSS", v: liczbaPL(ostatni.training_load as number | null) } : null,
        rodzajSportu(ostatni.sport as string) === "rower" && ostatni.np_watts
          ? { l: "NP", v: `${liczbaPL(ostatni.np_watts as number)} W` }
          : { l: rodzajSportu(ostatni.sport as string) === "rower" ? "Prędkość" : "Tempo", v: tempoLubPredkosc(ostatni.avg_speed as number | null, ostatni.sport as string) },
        { l: "Czas", v: czas(ostatni.moving_time as number | null) },
      ]
        .filter((x): x is { l: string; v: string } => Boolean(x))
        .slice(0, 3)
    : [];

  return (
    <>
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-full bg-blekit font-extrabold text-glowny">{inicjaly(ja)}</span>
          <div className="flex flex-col">
            <span className="text-[13px] text-szary first-letter:uppercase">{nazwaDnia}</span>
            <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Cześć{ja.first_name ? `, ${ja.first_name}` : ""}</h1>
          </div>
        </div>
        <Logo url={company.logo_url} nazwa={company.name} rozmiar={40} />
      </header>

      {!ap?.intervals_athlete_id ? (
        <Link href="/zawodnik/konto#intervals" className="flex flex-col gap-1 rounded-[22px] bg-ostrzezenie-tlo p-4 text-atrament no-underline">
          <span className="font-bold">Połącz konto intervals.icu</span>
          <span className="text-sm text-szary">Bez tego trener nie zobaczy Twoich treningów. Zobacz instrukcję →</span>
        </Link>
      ) : null}

      {ostatni ? (
        <Link href={`/zawodnik/raport?a=${ostatni.id}`} className="relative flex flex-col gap-3.5 overflow-hidden rounded-[28px] bg-glowny p-[22px] text-white no-underline hover:text-white">
          <svg viewBox="0 0 350 200" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
            <polyline points="0,180 130,165 190,115 280,135 350,95" fill="none" stroke="#17B7EC" strokeWidth="8" />
          </svg>
          <span className="relative self-start rounded-full bg-white px-[11px] py-[5px] text-xs font-bold text-glowny">
            Raport · {dataPL(ostatni.day as string, { weekday: "short", day: "numeric", month: "short" })}
          </span>
          <span className="relative text-[26px] leading-tight font-extrabold tracking-[-0.03em]">
            {(ostatni.name as string | null) ?? NAZWA_SPORTU[rodzajSportu(ostatni.sport as string)]}
          </span>
          <div className="relative grid grid-cols-3 gap-2">
            {statystyki.map((s) => (
              <span key={s.l} className="flex flex-col gap-0.5 rounded-2xl bg-[#0D4E7A] p-2.5">
                <span className="text-[11px] text-blekit-jasny">{s.l}</span>
                <span className="text-xl font-extrabold">{s.v}</span>
              </span>
            ))}
          </div>
        </Link>
      ) : (
        <section className="relative flex flex-col gap-2 overflow-hidden rounded-[28px] bg-glowny p-[22px] text-white">
          <span className="text-[22px] leading-tight font-extrabold tracking-[-0.03em]">Tu zobaczysz raport ostatniego treningu</span>
          <span className="text-sm text-[#E3F4FC]">Po każdym treningu z zegarka pojawi się realizacja planu i najważniejsze liczby.</span>
        </section>
      )}

      {[
        ["Dziś", dzisPlan],
        ["Jutro", jutroPlan],
      ].map(([tytul, lista]) =>
        (lista as typeof dzisPlan).length ? (
          <section key={tytul as string} className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between">
              <h2 className="m-0 text-lg font-extrabold">{tytul as string}</h2>
              <Link href="/zawodnik/plan" className="text-sm font-semibold">
                Cały plan
              </Link>
            </div>
            {(lista as typeof dzisPlan).map((p) => {
              const r = rodzajSportu(p.sport as string);
              const [bg, fg] = KOLOR_SPORTU[r];
              return (
                <div key={p.id as string} className="flex items-center gap-3.5 rounded-[22px] bg-white p-3.5 shadow-[0_6px_20px_rgba(10,42,66,0.06)]">
                  <span className="flex size-12 items-center justify-center rounded-2xl text-[11px] font-extrabold uppercase" style={{ background: bg, color: fg }}>
                    {NAZWA_SPORTU[r].slice(0, 5)}
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[15px] font-bold">{(p.name as string | null) ?? NAZWA_SPORTU[r]}</span>
                    <span className="text-[13px] text-szary">
                      {czas(p.moving_time as number | null)}
                      {p.training_load ? ` · TSS ${liczbaPL(p.training_load as number)}` : ""}
                    </span>
                  </span>
                </div>
              );
            })}
          </section>
        ) : null
      )}

      {widoczny("ctl") && ctl.length > 1 ? (
        <section className="flex flex-col gap-1.5 rounded-[22px] bg-white p-[18px] shadow-[0_6px_20px_rgba(10,42,66,0.06)]">
          <div className="flex items-baseline justify-between">
            <span className="text-[15px] font-bold">Twoja forma (fitness)</span>
            <span className="text-[22px] font-extrabold">
              {liczbaPL(ctlTeraz)}{" "}
              {ctlZmiana !== null ? (
                <span className="text-[13px]" style={{ color: ctlZmiana >= 0 ? "#17663E" : "#954006" }}>
                  {ctlZmiana >= 0 ? "+" : ""}
                  {liczbaPL(ctlZmiana)}
                </span>
              ) : null}
            </span>
          </div>
          <svg viewBox="0 0 320 64" role="img" aria-label="Fitness w ostatnich 6 tygodniach" className="block h-auto w-full">
            {(() => {
              const min = Math.min(...ctl);
              const max = Math.max(...ctl);
              const pkt = ctl.map((v, i) => `${((i / (ctl.length - 1)) * 320).toFixed(1)},${(58 - ((v - min) / (max - min || 1)) * 50).toFixed(1)}`);
              return (
                <>
                  <path d={`M0,64 L${pkt.join(" L")} L320,64 Z`} fill="#DDF2FB" />
                  <polyline points={pkt.join(" ")} fill="none" stroke="#17B7EC" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                </>
              );
            })()}
          </svg>
        </section>
      ) : null}
    </>
  );
}
