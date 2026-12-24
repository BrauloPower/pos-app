"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ikona, type NazwaIkony } from "@/components/Ikona";
import { Logo } from "@/components/Logo";

export type PozycjaMenu = { href: string; etykieta: string; ikona?: NazwaIkony; dokladnie?: boolean };

/** Menu panelu: szklany pasek z logo, zakładkami i awatarem. */
export function GornaNawigacja({
  pozycje,
  logoUrl,
  nazwaFirmy,
  krotkaNazwa,
  inicjaly,
  rola,
  kontoHref,
}: {
  pozycje: PozycjaMenu[];
  logoUrl: string;
  nazwaFirmy: string;
  krotkaNazwa: string;
  inicjaly: string;
  rola: string;
  kontoHref: string;
}) {
  const sciezka = usePathname();
  const aktywna = (p: PozycjaMenu) => (p.dokladnie ? sciezka === p.href : sciezka === p.href || sciezka.startsWith(p.href + "/"));

  return (
    <nav
      aria-label="Menu"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-okno py-1.5 pr-3 pl-2.5 shadow-karta md:rounded-full"
    >
      <Link href={pozycje[0]?.href ?? "/"} className="flex items-center gap-3 text-atrament no-underline">
        <Logo url={logoUrl} nazwa={nazwaFirmy} rozmiar={38} />
        <span className="flex flex-col leading-tight">
          <span className="text-base font-extrabold">{krotkaNazwa}</span>
          <span className="text-xs font-semibold text-szary">{rola}</span>
        </span>
      </Link>
      <div className="order-3 flex w-full gap-1 overflow-x-auto [scrollbar-width:none] md:order-none md:w-auto md:flex-wrap">
        {pozycje.map((p) => (
          <Link
            key={p.href}
            href={p.href}
            aria-current={aktywna(p) ? "page" : undefined}
            className={`flex items-center gap-2 rounded-full px-3.5 py-2 md:gap-1.5 md:px-2.5 2xl:gap-2 2xl:px-3.5 text-sm font-semibold whitespace-nowrap no-underline ${
              aktywna(p) ? "bg-wybrany text-white hover:text-white" : "text-atrament hover:bg-tlo hover:text-white"
            }`}
          >
            {p.ikona && <Ikona nazwa={p.ikona} rozmiar={18} kolorowa />}
            {p.etykieta}
          </Link>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Link
          href={kontoHref}
          aria-label="Moje konto i ustawienia"
          className="flex size-9 items-center justify-center rounded-full bg-blekit text-sm font-bold text-glowny no-underline"
        >
          {inicjaly}
        </Link>
        <form action="/auth/wyloguj" method="post">
          <button type="submit" className="min-h-8 rounded-md px-2 text-sm font-semibold text-szary hover:text-atrament">
            Wyloguj
          </button>
        </form>
      </div>
    </nav>
  );
}
