"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PozycjaMenu } from "@/components/GornaNawigacja";

/** Dolny pasek aplikacji zawodnika (styl B: granatowa pigułka, aktywna zakładka w akcencie). */
export function DolnaNawigacja({ pozycje }: { pozycje: PozycjaMenu[] }) {
  const sciezka = usePathname();
  const aktywna = (p: PozycjaMenu) => (p.dokladnie ? sciezka === p.href : sciezka === p.href || sciezka.startsWith(p.href + "/"));

  return (
    <nav
      aria-label="Menu"
      className="fixed inset-x-4 bottom-[max(16px,env(safe-area-inset-bottom))] z-20 mx-auto grid max-w-md gap-1 rounded-full bg-atrament p-1.5 shadow-[0_10px_30px_rgba(10,42,66,0.25)]"
      style={{ gridTemplateColumns: `repeat(${pozycje.length}, minmax(0, 1fr))` }}
    >
      {pozycje.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={aktywna(p) ? "page" : undefined}
          className={`flex min-h-[46px] items-center justify-center rounded-full text-xs font-bold no-underline ${
            aktywna(p) ? "bg-akcent text-[#04121F] hover:text-[#04121F]" : "text-szary-jasny hover:text-white"
          }`}
        >
          {p.etykieta}
        </Link>
      ))}
    </nav>
  );
}
