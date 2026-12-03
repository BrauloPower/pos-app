import { requireOnboarded, inicjaly } from "@/lib/auth";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { GornaNawigacja, type PozycjaMenu } from "@/components/GornaNawigacja";

export default async function UkladMotorycznego({ children }: { children: React.ReactNode }) {
  const profil = await requireOnboarded("sc_coach");
  const ustawienia = await getAppSettings();

  const pozycje: PozycjaMenu[] = [
    { href: "/motoryczny", etykieta: "Moi zawodnicy", dokladnie: true },
    { href: "/motoryczny/kalendarz", etykieta: "Kalendarz" },
    ...(modulWidoczny(ustawienia, "czat", "trener") ? [{ href: "/motoryczny/czat", etykieta: "Czat" }] : []),
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-3 px-2 pt-3 pb-8 sm:px-4">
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
