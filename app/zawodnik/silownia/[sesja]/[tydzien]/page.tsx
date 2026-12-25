import Link from "next/link";
import { redirect } from "next/navigation";
import { TreningSilowy } from "@/components/silownia/TreningSilowy";
import { requireOnboarded } from "@/lib/auth";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { zasadyProgresji } from "@/lib/silownia/trening";
import { wczytajOceneSesji } from "@/lib/silownia/ocena-serwer";
import { wczytajTrening } from "@/lib/silownia/trening-serwer";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Trening siłowy" };

export default async function StronaTreningu({ params }: { params: Promise<{ sesja: string; tydzien: string }> }) {
  const ja = await requireOnboarded("athlete");
  const { sesja, tydzien } = await params;
  const ustawienia = await getAppSettings();
  if (!modulWidoczny(ustawienia, "trening_silowy", "zawodnik")) redirect("/zawodnik/plan");
  const supabase = await createClient();
  const paczka = await wczytajTrening(supabase, ja.id, sesja, Number(tydzien), zasadyProgresji(ustawienia.company.silownia));
  if (!paczka)
    return (
      <section className="karta flex flex-col gap-3">
        <h1 className="naglowek">Nie ma takiego treningu</h1>
        <p className="m-0 text-sm text-szary">Trener mógł zmienić program. Sprawdź aktualny plan.</p>
        <Link href="/zawodnik/plan" className="przycisk self-start">
          Przejdź do planu
        </Link>
      </section>
    );
  const ocena = paczka.wpis ? await wczytajOceneSesji(supabase, ja.id, sesja, paczka.tydzien) : null;
  return <TreningSilowy key={`${sesja}:${tydzien}`} paczka={paczka} ocena={ocena} />;
}
