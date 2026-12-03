import { requireOnboarded } from "@/lib/auth";
import { daneCzatu } from "@/lib/czat-strona";
import { Czat } from "@/components/czat/Czat";

export const metadata = { title: "Czat" };

export default async function CzatZawodnika({ searchParams }: { searchParams: Promise<{ k?: string; r?: string; w?: string }> }) {
  const ja = await requireOnboarded("athlete");
  const { lista, aktywna } = await daneCzatu(ja, await searchParams);
  return <Czat key={`${aktywna?.klucz}-${aktywna?.thread}`} ja={{ id: ja.id, rola: ja.role }} baza="/zawodnik/czat" lista={lista} aktywna={aktywna} />;
}
