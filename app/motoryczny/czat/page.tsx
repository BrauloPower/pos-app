import { requireOnboarded } from "@/lib/auth";
import { daneCzatu } from "@/lib/czat-strona";
import { Czat } from "@/components/czat/Czat";

export const metadata = { title: "Czat" };

export default async function CzatMotorycznego({ searchParams }: { searchParams: Promise<{ k?: string; r?: string; w?: string }> }) {
  const ja = await requireOnboarded("sc_coach");
  const { lista, aktywna } = await daneCzatu(ja, await searchParams);
  return <Czat key={`${aktywna?.klucz}-${aktywna?.thread}`} ja={{ id: ja.id, rola: ja.role }} baza="/motoryczny/czat" lista={lista} aktywna={aktywna} />;
}
