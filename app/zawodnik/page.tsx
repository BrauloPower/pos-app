import Link from "next/link";
import { requireOnboarded, inicjaly } from "@/lib/auth";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { pobierzWskazniki } from "@/lib/wskazniki";
import { Ikona } from "@/components/Ikona";
import { Logo } from "@/components/Logo";
import { PrzyciskOceny } from "@/components/ocena/OcenaTreningu";
import { ocenaZ } from "@/lib/ocena";
import { PytanieOZgode } from "@/components/ai/PytanieOZgode";
import { wersjaZgody } from "@/lib/zgody";
import { Pierscien } from "@/components/Pierscien";
import { dataPL, dniTygodnia, dodajDni, dzisiaj, krotkiDzien, poniedzialek } from "@/lib/daty";
import { czas, liczbaPL, NAZWA_SPORTU, procent, rodzajSportu, tempoLubPredkosc } from "@/lib/format-sport";
import { NAZWA_ASYSTENTA } from "@/lib/moduly";
import { PrzyciskTreningu } from "@/components/silownia/PrzyciskTreningu";
import { stanySesji } from "@/lib/silownia/wyniki-serwer";
import { adresTreningu, kluczSesji } from "@/lib/silownia/trening";
import { jestOcena } from "@/lib/silownia/ocena";
import { noweOdpowiedzi } from "@/lib/silownia/ocena-serwer";
import { NowaZgodaZdrowie } from "@/components/NowaZgodaZdrowie";

/** Barwa okna i znak sportu. */
const SPORT: Record<string, { kolor: string; znak: string }> = {
  rower: { kolor: "#17A9DB", znak: "🚴" },
  bieg: { kolor: "#D9762B", znak: "🏃" },
  plywanie: { kolor: "#1FA38A", znak: "🏊" },
  silownia: { kolor: "#A77BF3", znak: "💪" },
  inne: { kolor: "#8CA3B5", znak: "🧘" },
};

export default async function StartZawodnika() {
  const ja = await requireOnboarded("athlete");
  const ustawienia = await getAppSettings();
  const { company } = ustawienia;
  const supabase = await createClient();
  const widocznosc = await pobierzWskazniki();
  const widoczny = (k: string) => widocznosc(k, "athlete");
  const dzis = dzisiaj();
  const jutro = dodajDni(dzis, 1);
  const tydzien = dniTygodnia(poniedzialek(dzis));
  const [pon, nd] = [tydzien[0], tydzien[6]];

  const [{ data: ostatni }, { data: plan }, { data: forma }, { data: ap }, { data: planTyg }, { data: zIntervals }, { data: wykTyg }, { data: zgodaAi }, { data: zgodaZdrowie }] = await Promise.all([
    supabase.from("activities").select("*, activity_feedback(feel, fatigue, comment)").eq("athlete_id", ja.id).order("start_local", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("planned_workouts").select("id, day, name, sport, moving_time, training_load, external_id").eq("athlete_id", ja.id).in("day", [dzis, jutro]).order("day"),
    supabase.from("wellness").select("day, ctl").eq("athlete_id", ja.id).gte("day", dodajDni(dzis, -42)).order("day"),
    supabase.from("athlete_profiles").select("intervals_athlete_id").eq("athlete_id", ja.id).maybeSingle(),
    supabase.from("plan_items").select("id, day, name, duration_secs, program_session_id, program_week").eq("athlete_id", ja.id).gte("day", pon).lte("day", nd).order("sort"),
    supabase.from("planned_workouts").select("id, day, name").eq("athlete_id", ja.id).is("external_id", null).gte("day", pon).lte("day", nd),
    supabase.from("activities").select("day, plan_id, app_plan_id").eq("athlete_id", ja.id).gte("day", pon).lte("day", nd),
    company.ai?.polaczony ? supabase.from("current_consents").select("granted").eq("user_id", ja.id).eq("type", "ai").eq("document_version", wersjaZgody("ai")).limit(1) : { data: null },
    supabase.from("current_consents").select("granted, document_version").eq("user_id", ja.id).eq("type", "health_data").limit(1),
  ]);

  const nazwaDnia = new Date().toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Warsaw" });
  const ctl = (forma ?? []).map((f) => f.ctl as number | null).filter((v): v is number => v !== null);
  const ctlTeraz = ctl.at(-1) ?? null;
  const ctlZmiana = ctl.length > 1 && ctlTeraz !== null ? ctlTeraz - ctl[0] : null;
  const jutroPlan = (plan ?? []).filter((p) => p.day === jutro);

  // Treningi siłowe z programu: dzisiejsze i zaczęte wcześniej w tym tygodniu
  const zProgramu = modulWidoczny(ustawienia, "trening_silowy", "zawodnik") ? (planTyg ?? []).filter((p) => p.program_session_id) : [];
  const [statusy, odpowiedzi] = await Promise.all([
    stanySesji(supabase, zProgramu.map((p) => p.program_session_id as string)),
    modulWidoczny(ustawienia, "trening_silowy", "zawodnik") ? noweOdpowiedzi(supabase, ja.id) : new Map<string, never>(),
  ]);
  const stanPlanu = (p: { program_session_id?: unknown; program_week?: unknown }) => statusy.get(kluczSesji(p.program_session_id as string, p.program_week as number));
  const statusPlanu = (p: { program_session_id?: unknown; program_week?: unknown }) => stanPlanu(p)?.status;
  const bezOceny = (p: { program_session_id?: unknown; program_week?: unknown }) => statusPlanu(p) === "zakonczony" && !jestOcena(stanPlanu(p)?.ocena) && zgodaZdrowie?.[0]?.granted === true;
  // ocena jest nieobowiązkowa, więc po dwóch dniach przestajemy o niej przypominać
  const silownia = zProgramu.filter((p) => p.day === dzis || (p.day < dzis && statusPlanu(p) === "w_trakcie") || (bezOceny(p) && (stanPlanu(p)?.dzien ?? "") >= dodajDni(dzis, -2)));

  // siłownia ma własne okno, więc nie powtarza się na liście z intervals.icu
  const wOknie = new Set(silownia.map((p) => `pos-${p.id}`));
  const dzisPlan = (plan ?? []).filter((p) => p.day === dzis && !wOknie.has(p.external_id as string));

  // Tydzień: ile zaplanowanych treningów jest wykonanych (jak w zakładce Plan)
  const wykonane = new Set((wykTyg ?? []).flatMap((a) => [a.plan_id, a.app_plan_id]).filter(Boolean) as string[]);
  const zaplanowane = [...(planTyg ?? []), ...(zIntervals ?? [])].map((p) => ({ dzien: p.day as string, nazwa: p.name as string | null, zrobiony: wykonane.has(p.id as string) || ("program_session_id" in p && statusPlanu(p) === "zakonczony") }));
  const zrobione = zaplanowane.filter((p) => p.zrobiony).length;
  const zostalo = zaplanowane.filter((p) => !p.zrobiony && p.dzien >= dzis);
  const dni = tydzien.map((d) => {
    const p = zaplanowane.filter((x) => x.dzien === d);
    const zrobioneDnia = p.filter((x) => x.zrobiony).length;
    const jestTrening = (wykTyg ?? []).some((a) => a.day === d);
    return { d, pct: p.length ? (zrobioneDnia / p.length) * 100 : jestTrening ? 100 : null, opis: p.length ? `${zrobioneDnia} z ${p.length} wykonane` : jestTrening ? "trening poza planem" : "bez planu" };
  });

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
        <Link href="/zawodnik/konto#intervals" className="flex flex-col gap-1 rounded-lg bg-ostrzezenie-tlo p-4 text-atrament no-underline">
          <span className="font-bold">Połącz konto intervals.icu</span>
          <span className="text-sm text-szary">Bez tego trener nie zobaczy Twoich treningów. Zobacz instrukcję →</span>
        </Link>
      ) : null}

      {silownia.map((p) => (
        <section key={p.id as string} className="flex flex-col gap-3 rounded-lg p-4 shadow-karta" style={{ background: "linear-gradient(135deg, color-mix(in srgb, #A77BF3 42%, transparent), color-mix(in srgb, #A77BF3 18%, transparent)), var(--color-okno)" }} aria-label="Trening siłowy">
          <div className="flex items-center gap-3.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-[22px]" aria-hidden="true">
              💪
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-[15px] font-bold">{p.name as string}</span>
              <span className="text-[13px] text-blekit-jasny">
                {p.day === dzis ? "Dziś" : dataPL(p.day as string, { weekday: "long" })} · {czas(p.duration_secs as number | null)}
              </span>
            </span>
          </div>
          <PrzyciskTreningu sesja={p.program_session_id as string} tydzien={p.program_week as number} status={statusPlanu(p)} dzien={p.day as string} dzis={dzis} czeka={bezOceny(p) ? "ocena" : undefined} />
        </section>
      ))}

      {[...odpowiedzi.values()].slice(0, 3).map((o) => (
        <Link key={kluczSesji(o.sesja, o.tydzien)} href={adresTreningu(o.sesja, o.tydzien)} className="flex items-center gap-3 rounded-lg bg-blekit p-4 text-atrament no-underline">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-bold">Trener odpowiedział</span>
            <span className="truncate text-[13px] text-szary">
              {o.nazwa} · tydzień {o.tydzien}
            </span>
          </span>
          <span aria-hidden="true">→</span>
        </Link>
      ))}

      {zgodaZdrowie?.[0]?.granted && zgodaZdrowie[0].document_version !== wersjaZgody("health_data") && <NowaZgodaZdrowie />}
      {zgodaAi?.length === 0 && <PytanieOZgode />}
      {zgodaAi?.[0]?.granted && modulWidoczny(ustawienia, "asystent", "zawodnik") && (
        <section className="karta flex flex-col gap-2.5" aria-label="Asystent">
          <Link href="/zawodnik/asystent" className="flex items-center gap-2.5 text-atrament no-underline">
            <Ikona nazwa="agent" rozmiar={24} kolorowa />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[15px] font-bold">{NAZWA_ASYSTENTA}</span>
              <span className="text-[13px] text-szary">Zapytaj o swoje treningi i plan</span>
            </span>
            <span aria-hidden="true">→</span>
          </Link>
          <div className="flex flex-wrap gap-1.5">
            {["Znajdź mój najlepszy trening", "Trening mi wypadł. Co teraz?"].map((p) => (
              <Link key={p} href={`/zawodnik/asystent?q=${encodeURIComponent(p)}`} className="flex min-h-8 items-center rounded-full border border-ramka bg-tlo px-3 text-[12px] font-semibold text-atrament no-underline">
                {p}
              </Link>
            ))}
          </div>
        </section>
      )}

      {widoczny("week_completion") && (
        <section className="karta flex flex-col gap-4" aria-label="Ten tydzień">
          <div className="flex items-center gap-5">
            <Pierscien pct={zaplanowane.length ? (zrobione / zaplanowane.length) * 100 : null} rozmiar={88} grubosc={9}>
              <span className="text-[22px] font-bold">{zaplanowane.length ? procent((zrobione / zaplanowane.length) * 100) : "—"}</span>
            </Pierscien>
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="m-0 text-lg font-bold">{zaplanowane.length ? `${zrobione} z ${zaplanowane.length} wykonane` : "Brak planu na ten tydzień"}</h2>
              <p className="m-0 text-sm text-szary">
                {zostalo.length
                  ? `Zostało: ${zostalo
                      .slice(0, 3)
                      .map((p) => p.nazwa ?? "trening")
                      .join(", ")}${zostalo.length > 3 ? ` i ${zostalo.length - 3} więcej` : ""}.`
                  : zaplanowane.length
                    ? "Nic więcej w planie tego tygodnia."
                    : "Trener jeszcze go nie dodał."}
              </p>
            </div>
          </div>
          <ol className="m-0 grid list-none grid-cols-7 gap-1 p-0">
            {dni.map(({ d, pct, opis }) => (
              <li key={d}>
                <Link
                  href="/zawodnik/plan"
                  aria-label={`${dataPL(d, { weekday: "long", day: "numeric", month: "long" })}: ${opis}`}
                  aria-current={d === dzis ? "date" : undefined}
                  className={`flex flex-col items-center gap-1.5 rounded-xl py-2 text-atrament no-underline hover:text-white ${d === dzis ? "bg-blekit outline-1 -outline-offset-1 outline-akcent" : ""}`}
                >
                  <span className={`text-[12px] font-semibold first-letter:uppercase ${d === dzis ? "" : "text-szary"}`}>{krotkiDzien(d)}</span>
                  <Pierscien pct={pct} rozmiar={34} grubosc={3.5}>
                    <span className="font-mono text-[12px] font-semibold">{dataPL(d, { day: "numeric" })}</span>
                  </Pierscien>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      {ostatni ? (
        <div className="flex flex-col gap-2">
        <Link href={`/zawodnik/raport?a=${ostatni.id}`} className="relative flex flex-col gap-3.5 overflow-hidden hero p-[22px] text-white no-underline hover:text-white">
          <span className="self-start rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
            Raport · {dataPL(ostatni.day as string, { weekday: "short", day: "numeric", month: "short" })}
          </span>
          <span className="relative text-[26px] leading-tight font-extrabold tracking-[-0.03em]">
            {(ostatni.name as string | null) ?? NAZWA_SPORTU[rodzajSportu(ostatni.sport as string)]}
          </span>
          <div className="relative grid grid-cols-3 gap-2">
            {statystyki.map((s) => (
              <span key={s.l} className="flex flex-col gap-0.5 rounded-2xl bg-white/10 p-2.5">
                <span className="text-[11px] text-blekit-jasny">{s.l}</span>
                <span className="text-xl font-extrabold">{s.v}</span>
              </span>
            ))}
          </div>
        </Link>
        <PrzyciskOceny
          id={ostatni.id as string}
          nazwa={(ostatni.name as string | null) ?? NAZWA_SPORTU[rodzajSportu(ostatni.sport as string)]}
          opis={dataPL(ostatni.day as string, { weekday: "short", day: "numeric", month: "short" })}
          ocena={ocenaZ(ostatni)}
        />
        </div>
      ) : (
        <section className="relative flex flex-col gap-2 overflow-hidden hero p-[22px] text-white">
          <span className="text-[22px] leading-tight font-extrabold tracking-[-0.03em]">Tu zobaczysz raport ostatniego treningu</span>
          <span className="text-sm text-blekit-jasny">Po każdym treningu z zegarka pojawi się realizacja planu i najważniejsze liczby.</span>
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
              const { kolor, znak } = SPORT[r];
              return (
                <div
                  key={p.id as string}
                  className="flex items-center gap-3.5 rounded-lg p-4 shadow-karta"
                  style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${kolor} 42%, transparent), color-mix(in srgb, ${kolor} 18%, transparent)), var(--color-okno)` }}
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-[22px]" aria-hidden="true">
                    {znak}
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[15px] font-bold">{(p.name as string | null) ?? NAZWA_SPORTU[r]}</span>
                    <span className="text-[13px] text-blekit-jasny">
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
        <section className="flex flex-col gap-1.5 rounded-lg bg-okno p-[18px] shadow-karta">
          <div className="flex items-baseline justify-between">
            <span className="text-[15px] font-bold">Twoja forma (fitness)</span>
            <span className="text-[22px] font-extrabold">
              {liczbaPL(ctlTeraz)}{" "}
              {ctlZmiana !== null ? (
                <span className="text-[13px]" style={{ color: ctlZmiana >= 0 ? "var(--color-ok)" : "var(--color-ostrzezenie)" }}>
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
                  <path d={`M0,64 L${pkt.join(" L")} L320,64 Z`} fill="rgb(23 183 236 / 0.18)" />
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
