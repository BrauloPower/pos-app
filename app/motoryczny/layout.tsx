import { requireOnboarded, inicjaly } from "@/lib/auth";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { GornaNawigacja, type PozycjaMenu } from "@/components/GornaNawigacja";
import { sumaNieprzeczytanych } from "@/lib/czat";

export default async function UkladMotorycznego({ children }: { children: React.ReactNode }) {
  const profil = await requireOnboarded("sc_coach");
  const [ustawienia, nieprzeczytane] = await Promise.all([getAppSettings(), sumaNieprzeczytanych()]);
  const czat = (n: string) => (nieprzeczytane ? `${n} (${nieprzeczytane})` : n);

  const pozycje: PozycjaMenu[] = [
    { href: "/motoryczny", ikona: "zawodnicy" as const, etykieta: "Moi zawodnicy", dokladnie: true },
    { href: "/motoryczny/kalendarz", ikona: "kalendarz" as const, etykieta: "Kalendarz" },
    ...(modulWidoczny(ustawienia, "trening_silowy", "trener") ? [{ href: "/motoryczny/cwiczenia", ikona: "silownia" as const, etykieta: "Ćwiczenia" }] : []),
    ...(modulWidoczny(ustawienia, "czat", "trener") ? [{ href: "/motoryczny/czat", ikona: "czat" as const, etykieta: czat("Czat") }] : []),
    ...(modulWidoczny(ustawienia, "platnosci", "trener") ? [{ href: "/motoryczny/platnosci", ikona: "platnosci" as const, etykieta: "Płatności" }] : []),
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-3 px-2 pt-[max(12px,env(safe-area-inset-top))] pb-8 sm:px-4">
      <GornaNawigacja
        pozycje={pozycje}
        logoUrl={ustawienia.company.logo_url}
        nazwaFirmy={ustawienia.company.name}
        krotkaNazwa={ustawienia.company.short_name || ustawienia.company.name}
        inicjaly={inicjaly(profil)}
        rola="Trener motoryczny"
        kontoHref="/motoryczny/konto"
      />
      <main className="flex flex-col gap-3">{children}</main>
    </div>
  );
}
