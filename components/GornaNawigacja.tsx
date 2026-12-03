"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/Logo";

export type PozycjaMenu = { href: string; etykieta: string; dokladnie?: boolean };

/** Menu panelu w stylu B: biała „pigułka” z logo, zakładkami i awatarem. */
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
      className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] bg-white py-2.5 pr-3 pl-3.5 shadow-[0_8px_30px_rgba(10,42,66,0.06)] md:rounded-full"
    >
      <Link href={pozycje[0]?.href ?? "/"} className="flex items-center gap-3 text-atrament no-underline">
        <Logo url={logoUrl} nazwa={nazwaFirmy} rozmiar={44} />
        <span className="flex flex-col leading-tight">
          <span className="text-base font-extrabold">{krotkaNazwa}</span>
          <span className="text-xs font-semibold text-szary">{rola}</span>
        </span>
      </Link>
      <div className="order-3 flex w-full gap-1 overflow-x-auto md:order-none md:w-auto md:flex-wrap">
        {pozycje.map((p) => (
          <Link
            key={p.href}
            href={p.href}
            aria-current={aktywna(p) ? "page" : undefined}
            className={`rounded-full px-[18px] py-[11px] text-sm font-semibold whitespace-nowrap no-underline ${
              aktywna(p) ? "bg-atrament text-white hover:text-white" : "text-szary hover:bg-tlo hover:text-atrament"
            }`}
          >
            {p.etykieta}
          </Link>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Link
          href={kontoHref}
          aria-label="Moje konto i ustawienia"
          className="flex size-11 items-center justify-center rounded-full bg-blekit text-sm font-bold text-glowny no-underline"
        >
          {inicjaly}
        </Link>
        <form action="/auth/wyloguj" method="post">
          <button type="submit" className="min-h-11 rounded-full px-3 text-sm font-semibold text-szary hover:text-atrament">
            Wyloguj
          </button>
        </form>
      </div>
    </nav>
  );
}
