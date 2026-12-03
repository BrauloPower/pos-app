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
    <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-[22px] px-4 pt-6 pb-10 sm:px-8">
      <GornaNawigacja
        pozycje={pozycje}
        logoUrl={ustawienia.company.logo_url}
        nazwaFirmy={ustawienia.company.name}
        krotkaNazwa={ustawienia.company.short_name || ustawienia.company.name}
        inicjaly={inicjaly(profil)}
        rola="Trener motoryczny"
        kontoHref="/motoryczny/konto"
      />
      <main className="flex flex-col gap-5">{children}</main>
    </div>
  );
}
