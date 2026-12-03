import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";

// Wspólny adres z powiadomień – kieruje do czatu w panelu danej roli.
export default async function CzatPrzekierowanie({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ja = await getCurrentProfile();
  if (!ja) redirect("/login");
  const q = new URLSearchParams(await searchParams).toString();
  const baza = ja.role === "head_coach" ? "/trener/czat" : ja.role === "sc_coach" ? "/motoryczny/czat" : "/zawodnik/czat";
  redirect(q ? `${baza}?${q}` : baza);
}
