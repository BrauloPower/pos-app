import { requireOnboarded, inicjaly } from "@/lib/auth";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { GornaNawigacja, type PozycjaMenu } from "@/components/GornaNawigacja";

export default async function UkladTrenera({ children }: { children: React.ReactNode }) {
  const profil = await requireOnboarded("head_coach");
  const ustawienia = await getAppSettings();

  const pozycje: PozycjaMenu[] = [
    { href: "/trener", etykieta: "Pulpit", dokladnie: true },
    { href: "/trener/zawodnicy", etykieta: "Zawodnicy" },
    { href: "/trener/kalendarz", etykieta: "Kalendarz" },
    ...(modulWidoczny(ustawienia, "czat", "trener") ? [{ href: "/trener/czat", etykieta: "Grupy i czat" }] : []),
    ...(modulWidoczny(ustawienia, "badania", "trener") ? [{ href: "/trener/badania", etykieta: "Badania" }] : []),
    ...(modulWidoczny(ustawienia, "platnosci", "trener") ? [{ href: "/trener/platnosci", etykieta: "Płatności" }] : []),
    { href: "/trener/ustawienia", etykieta: "Ustawienia" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-[22px] px-4 pt-6 pb-10 sm:px-8">
      <GornaNawigacja
        pozycje={pozycje}
        logoUrl={ustawienia.company.logo_url}
        nazwaFirmy={ustawienia.company.name}
        krotkaNazwa={ustawienia.company.short_name || ustawienia.company.name}
        inicjaly={inicjaly(profil)}
        rola="Trener główny"
        kontoHref="/trener/ustawienia"
      />
      <main className="flex flex-col gap-5">{children}</main>
    </div>
  );
}
