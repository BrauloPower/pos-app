import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requireOnboarded, imieNazwisko, inicjaly } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pobierzWskazniki } from "@/lib/wskazniki";
import { daneTreningu, daneTygodnia } from "@/lib/raporty";
import { dataPL, dodajDni, dzisiaj, poniedzialek } from "@/lib/daty";
import { NAZWA_SPORTU, procent, rodzajSportu } from "@/lib/format-sport";
import { CIASTKO_KALENDARZA, czytajKalendarz } from "@/lib/plan/ostatni-kalendarz";
import { RaportTreningu } from "@/components/raport/RaportTreningu";
import { RaportTygodnia } from "@/components/raport/RaportTygodnia";
import { WyborTreningu } from "@/components/raport/WyborTreningu";

export const metadata = { title: "Raport zawodnika" };

export default async function RaportTrenera({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tryb?: string; a?: string; w?: string; plan?: string }>;
}) {
  await requireOnboarded("head_coach");
  const { id } = await params;
  const { tryb = "trening", a, w, plan } = await searchParams;
  const supabase = await createClient();
  const [{ data: p }, widocznosc, { data: regula }] = await Promise.all([
    supabase.from("profiles").select("id, first_name, last_name, email, role").eq("id", id).maybeSingle(),
    pobierzWskazniki(),
    supabase.from("alert_rules").select("threshold").eq("key", "interval_realization").maybeSingle(),
  ]);
  if (!p || p.role !== "athlete") notFound();

  const widoczny = (k: string) => widocznosc(k, "coach");
  const progInterwalu = (regula?.threshold as number | null) ?? 90;

  // Wejście z kalendarza: strzałka wraca do tego samego planu i tygodnia
  const kal = plan ? czytajKalendarz((await cookies()).get(CIASTKO_KALENDARZA)?.value) : null;
  const powrot = plan ? `/trener/kalendarz?z=${id}${kal?.z === id ? `&w=${kal.w}` : ""}` : null;
  const base = `/trener/raport/${id}?${plan ? "plan=1&" : ""}`;
  const pon = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? poniedzialek(w) : poniedzialek(dzisiaj());

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-md bg-blekit font-extrabold text-glowny">{inicjaly(p)}</span>
          <div className="flex flex-col">
            <Link href={powrot ?? "/trener/zawodnicy"} className={powrot ? "text-sm font-bold" : "text-xs font-semibold"}>
              {powrot ? "← Wróć do planu" : "← Zawodnicy"}
            </Link>
            <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">{imieNazwisko(p)}</h1>
          </div>
        </div>
        <nav aria-label="Tryb raportu" className="grid grid-cols-2 gap-1 rounded-full bg-okno p-1 shadow-karta">
          {[
            ["trening", "Pojedynczy trening"],
            ["tydzien", "Tydzień"],
          ].map(([t, l]) => (
            <Link
              key={t}
              href={`${base}tryb=${t}`}
              aria-current={tryb === t ? "page" : undefined}
              className={`min-h-11 rounded-full px-5 py-3 text-center text-sm font-bold no-underline ${tryb === t ? "bg-wybrany text-white hover:text-white" : "text-szary"}`}
            >
              {l}
            </Link>
          ))}
        </nav>
      </div>

      {tryb === "tydzien" ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`${base}tryb=tydzien&w=${dodajDni(pon, -7)}`} className="przycisk-jasny">
              ← Poprzedni
            </Link>
            <span className="px-2 text-sm font-semibold">
              Tydzień {dataPL(pon)} – {dataPL(dodajDni(pon, 6))}
            </span>
            {pon < poniedzialek(dzisiaj()) ? (
              <Link href={`${base}tryb=tydzien&w=${dodajDni(pon, 7)}`} className="przycisk-jasny">
                Następny →
              </Link>
            ) : null}
          </div>
          <RaportTygodnia d={await daneTygodnia(id, pon)} widoczny={widoczny} hrefTreningu={(aid) => `${base}tryb=trening&a=${aid}`} />
        </>
      ) : (
        <SekcjaTreningu id={id} aktywnoscId={a} widoczny={widoczny} progInterwalu={progInterwalu} base={base} />
      )}
    </>
  );
}

async function SekcjaTreningu({
  id,
  aktywnoscId,
  widoczny,
  progInterwalu,
  base,
}: {
  id: string;
  aktywnoscId?: string;
  widoczny: (k: string) => boolean;
  progInterwalu: number;
  base: string;
}) {
  const d = await daneTreningu(id, aktywnoscId);
  if (!d.aktywnosc) {
    return (
      <section className="karta">
        <p className="m-0 text-sm text-szary">
          Brak treningów z ostatnich 90 dni. Sprawdź, czy zawodnik jest połączony z intervals.icu (Ustawienia › intervals.icu).
        </p>
      </section>
    );
  }
  return (
    <>
      <WyborTreningu
        bazowyHref={`${base}tryb=trening&a=`}
        wybrany={d.aktywnosc.id}
        opcje={d.lista.map((x) => ({
          id: x.id as string,
          etykieta: `${dataPL(x.day as string, { weekday: "short", day: "numeric", month: "short" })} · ${NAZWA_SPORTU[rodzajSportu(x.sport as string | null)]} · ${x.name ?? ""}${x.realization_pct !== null ? ` · ${procent(x.realization_pct as number)}` : ""}`,
        }))}
      />
      <RaportTreningu
        akt={d.aktywnosc}
        plan={d.plan ?? null}
        przebiegi={d.przebiegi ?? null}
        alerty={d.alerty ?? []}
        wellnessDnia={d.wellnessDnia ?? null}
        ocena={d.ocena ?? null}
        widoczny={widoczny}
        progInterwalu={progInterwalu}
        dla="trener"
      />
    </>
  );
}
