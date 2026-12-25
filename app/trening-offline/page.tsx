import type { Metadata } from "next";
import { TreningBezSieci } from "@/components/silownia/TreningBezSieci";

// Pusty ekran treningu bez danych. Service worker pokazuje go bez sieci pod adresem otwartego wcześniej treningu.
export const dynamic = "force-static";
export const metadata: Metadata = { title: "Trening siłowy", robots: { index: false } };

export default function Strona() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-3 px-3 pt-[max(12px,env(safe-area-inset-top))] pb-28">
      <TreningBezSieci />
    </main>
  );
}
