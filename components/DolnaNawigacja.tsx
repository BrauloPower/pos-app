"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ikona } from "@/components/Ikona";
import type { PozycjaMenu } from "@/components/GornaNawigacja";

/** Dolny pasek aplikacji zawodnika (szklana pigułka z ikonami). */
export function DolnaNawigacja({ pozycje }: { pozycje: PozycjaMenu[] }) {
  const sciezka = usePathname();
  const aktywna = (p: PozycjaMenu) => (p.dokladnie ? sciezka === p.href : sciezka === p.href || sciezka.startsWith(p.href + "/"));

  return (
    <nav
      aria-label="Menu"
      className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-20 mx-auto grid max-w-md rounded-full bg-panel/85 p-1.5 shadow-karta backdrop-blur-xl"
      style={{ gridTemplateColumns: `repeat(${pozycje.length}, minmax(0, 1fr))` }}
    >
      {pozycje.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={aktywna(p) ? "page" : undefined}
          className={`flex min-h-11 md:min-h-[52px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold no-underline ${
            aktywna(p) ? "bg-wybrany text-white hover:text-white" : "text-szary hover:text-white"
          }`}
        >
          {p.ikona && <Ikona nazwa={p.ikona} rozmiar={20} kolorowa />}
          <span className="max-w-full truncate">{p.etykieta}</span>
        </Link>
      ))}
    </nav>
  );
}
