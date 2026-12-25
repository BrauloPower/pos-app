import { redirect } from "next/navigation";
import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { wymaganaNotatka } from "@/lib/plan/notatka";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { DolnaNawigacja } from "@/components/DolnaNawigacja";
import type { PozycjaMenu } from "@/components/GornaNawigacja";
import { NoweKomunikaty } from "@/components/komunikaty/NoweKomunikaty";
import { sumaNieprzeczytanych } from "@/lib/czat";
import { kwotaPL, zaleglosc } from "@/lib/platnosci";
import { OknoZaleglosci } from "@/components/platnosci/OknoZaleglosci";
import { PoTreningu } from "@/components/ocena/PoTreningu";
import { WysylkaTreningow } from "@/components/silownia/WysylkaTreningow";
import Pakiet from "./pakiet/page";

export default async function UkladZawodnika({ children }: { children: React.ReactNode }) {
  const ja = await requireOnboarded("athlete");
  // Notatka tygodniowa jest obowiązkowa – do czasu wypełnienia aplikacja jest zablokowana.
  const supabase = await createClient();
  const [notatka, ustawienia, nieprzeczytane, zal] = await Promise.all([
    wymaganaNotatka(supabase, ja.id, ja.onboarded_at),
    getAppSettings(),
    sumaNieprzeczytanych(),
    zaleglosc(supabase, ja.id),
  ]);
  if (notatka) redirect("/notatka");

  const pozycje: PozycjaMenu[] = [
    { href: "/zawodnik", ikona: "start" as const, etykieta: "Start", dokladnie: true },
    { href: "/zawodnik/plan", ikona: "kalendarz" as const, etykieta: "Plan" },
    ...(modulWidoczny(ustawienia, "badania", "zawodnik") ? [{ href: "/zawodnik/badania", ikona: "badania" as const, etykieta: "Badania" }] : []),
    ...(modulWidoczny(ustawienia, "czat", "zawodnik") ? [{ href: "/zawodnik/czat", ikona: "czat" as const, etykieta: nieprzeczytane ? `Czat (${nieprzeczytane})` : "Czat" }] : []),
    ...(modulWidoczny(ustawienia, "platnosci", "zawodnik") ? [{ href: "/zawodnik/pakiet", ikona: "platnosci" as const, etykieta: zal.od ? "Pakiet (!)" : "Pakiet" }] : []),
    { href: "/zawodnik/konto", ikona: "konto" as const, etykieta: "Konto" },
  ];

  // Zaległość ponad miesiąc – zamiast aplikacji tylko płatności (i Konto)
  if (zal.blokada) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-3 pt-[max(12px,env(safe-area-inset-top))] pb-28">
        <main className="flex flex-col gap-3">
          <Pakiet searchParams={Promise.resolve({})} />
        </main>
        <DolnaNawigacja pozycje={[{ href: "/zawodnik/pakiet", ikona: "platnosci" as const, etykieta: "Płatności" }]} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-3 pt-[max(12px,env(safe-area-inset-top))] pb-28">
      <WysylkaTreningow zawodnik={ja.id} />
      <NoweKomunikaty athleteId={ja.id} />
      {zal.od && <OknoZaleglosci kwota={kwotaPL(zal.kwota)} od={zal.od.split("-").reverse().join(".")} />}
      <PoTreningu athleteId={ja.id} />
      <main className="flex flex-col gap-3">{children}</main>
      <DolnaNawigacja pozycje={pozycje} />
    </div>
  );
}
