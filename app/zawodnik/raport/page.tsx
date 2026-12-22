import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pobierzWskazniki } from "@/lib/wskazniki";
import { daneTreningu } from "@/lib/raporty";
import { dataPL } from "@/lib/daty";
import { NAZWA_SPORTU, rodzajSportu } from "@/lib/format-sport";
import { PrzyciskOceny } from "@/components/ocena/OcenaTreningu";
import { RaportTreningu } from "@/components/raport/RaportTreningu";
import { WyborTreningu } from "@/components/raport/WyborTreningu";

export const metadata = { title: "Raport" };

export default async function RaportZawodnika({ searchParams }: { searchParams: Promise<{ a?: string }> }) {
  const ja = await requireOnboarded("athlete");
  const { a } = await searchParams;
  const widocznosc = await pobierzWskazniki();
  const supabase = await createClient();
  const { data: regula } = await supabase.from("alert_rules").select("threshold").eq("key", "interval_realization").maybeSingle();
  const d = await daneTreningu(ja.id, a);

  if (!d.aktywnosc) {
    return (
      <section className="karta flex flex-col gap-2">
        <h1 className="naglowek text-2xl">Raport</h1>
        <p className="m-0 text-sm text-szary">Nie ma jeszcze treningów. Raport pojawi się po pierwszym treningu wgranym do intervals.icu.</p>
      </section>
    );
  }

  return (
    <>
      <WyborTreningu
        bazowyHref="/zawodnik/raport?a="
        wybrany={d.aktywnosc.id}
        opcje={d.lista.map((x) => ({
          id: x.id as string,
          etykieta: `${dataPL(x.day as string, { weekday: "short", day: "numeric", month: "short" })} · ${x.name ?? NAZWA_SPORTU[rodzajSportu(x.sport as string | null)]}`,
        }))}
      />
      <PrzyciskOceny
        key={d.aktywnosc.id}
        id={d.aktywnosc.id}
        nazwa={d.aktywnosc.name ?? NAZWA_SPORTU[rodzajSportu(d.aktywnosc.sport)]}
        opis={dataPL(d.aktywnosc.day, { weekday: "short", day: "numeric", month: "short" })}
        ocena={d.ocena ?? null}
      />
      <div className="flex flex-col gap-3 [&_.karta]:p-4">
        <RaportTreningu
          akt={d.aktywnosc}
          plan={d.plan ?? null}
          przebiegi={d.przebiegi ?? null}
          alerty={d.alerty ?? []}
          wellnessDnia={d.wellnessDnia ?? null}
          widoczny={(k) => widocznosc(k, "athlete")}
          progInterwalu={(regula?.threshold as number | null) ?? 90}
          dla="zawodnik"
        />
      </div>
    </>
  );
}
