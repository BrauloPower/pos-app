import { redirect } from "next/navigation";
import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { wymaganaNotatka } from "@/lib/plan/notatka";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { DolnaNawigacja } from "@/components/DolnaNawigacja";
import type { PozycjaMenu } from "@/components/GornaNawigacja";

export default async function UkladZawodnika({ children }: { children: React.ReactNode }) {
  const ja = await requireOnboarded("athlete");
  // Notatka tygodniowa jest obowiązkowa – do czasu wypełnienia aplikacja jest zablokowana.
  if (await wymaganaNotatka(await createClient(), ja.id, ja.onboarded_at)) redirect("/notatka");
  const ustawienia = await getAppSettings();

  const pozycje: PozycjaMenu[] = [
    { href: "/zawodnik", etykieta: "Start", dokladnie: true },
    { href: "/zawodnik/plan", etykieta: "Plan" },
    ...(modulWidoczny(ustawienia, "badania", "zawodnik") ? [{ href: "/zawodnik/badania", etykieta: "Badania" }] : []),
    ...(modulWidoczny(ustawienia, "czat", "zawodnik") ? [{ href: "/zawodnik/czat", etykieta: "Czat" }] : []),
    { href: "/zawodnik/konto", etykieta: "Konto" },
  ];

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-[max(24px,env(safe-area-inset-top))] pb-32">
      <main className="flex flex-col gap-4">{children}</main>
      <DolnaNawigacja pozycje={pozycje} />
    </div>
  );
}
