import Link from "next/link";
import { requireOnboarded } from "@/lib/auth";
import { daneCzatu } from "@/lib/czat-strona";
import { Czat } from "@/components/czat/Czat";

export const metadata = { title: "Czat" };

export default async function CzatTrenera({ searchParams }: { searchParams: Promise<{ k?: string; r?: string; w?: string }> }) {
  const ja = await requireOnboarded("head_coach");
  const { lista, aktywna } = await daneCzatu(ja, await searchParams);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 text-xl font-extrabold">Czat</h1>
        <Link href="/trener/komunikaty" className="przycisk-jasny">
          Komunikaty
        </Link>
        <Link href="/trener/grupy" className="przycisk-jasny">
          Grupy
        </Link>
      </div>
      <Czat key={`${aktywna?.klucz}-${aktywna?.thread}`} ja={{ id: ja.id, rola: ja.role }} baza="/trener/czat" lista={lista} aktywna={aktywna} />
    </>
  );
}
