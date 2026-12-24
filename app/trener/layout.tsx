import { requireOnboarded, inicjaly } from "@/lib/auth";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { GornaNawigacja, type PozycjaMenu } from "@/components/GornaNawigacja";
import { sumaNieprzeczytanych } from "@/lib/czat";
import { NAZWA_ASYSTENTA } from "@/lib/moduly";

export default async function UkladTrenera({ children }: { children: React.ReactNode }) {
  const profil = await requireOnboarded("head_coach");
  const [ustawienia, nieprzeczytane] = await Promise.all([getAppSettings(), sumaNieprzeczytanych()]);
  const czat = (n: string) => (nieprzeczytane ? `${n} (${nieprzeczytane})` : n);

  const pozycje: PozycjaMenu[] = [
    { href: "/trener", ikona: "pulpit" as const, etykieta: "Pulpit", dokladnie: true },
    { href: "/trener/zawodnicy", ikona: "zawodnicy" as const, etykieta: "Zawodnicy" },
    { href: "/trener/kalendarz", ikona: "kalendarz" as const, etykieta: "Kalendarz" },
    ...(modulWidoczny(ustawienia, "trening_silowy", "trener") ? [{ href: "/trener/cwiczenia", ikona: "silownia" as const, etykieta: "Ćwiczenia" }] : []),
    { href: "/trener/agent", ikona: "agent" as const, etykieta: NAZWA_ASYSTENTA },
    ...(modulWidoczny(ustawienia, "czat", "trener") ? [{ href: "/trener/czat", ikona: "czat" as const, etykieta: czat("Czat") }] : []),
    ...(modulWidoczny(ustawienia, "badania", "trener") ? [{ href: "/trener/badania", ikona: "badania" as const, etykieta: "Badania" }] : []),
    ...(modulWidoczny(ustawienia, "platnosci", "trener") ? [{ href: "/trener/platnosci", ikona: "platnosci" as const, etykieta: "Płatności" }] : []),
    { href: "/trener/ustawienia", ikona: "ustawienia" as const, etykieta: "Ustawienia" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-3 px-2 pt-[max(12px,env(safe-area-inset-top))] pb-8 sm:px-4">
      <GornaNawigacja
        pozycje={pozycje}
        logoUrl={ustawienia.company.logo_url}
        nazwaFirmy={ustawienia.company.name}
        krotkaNazwa={ustawienia.company.short_name || ustawienia.company.name}
        inicjaly={inicjaly(profil)}
        rola="Trener główny"
        kontoHref="/trener/ustawienia"
      />
      <main className="flex flex-col gap-3">{children}</main>
    </div>
  );
}
