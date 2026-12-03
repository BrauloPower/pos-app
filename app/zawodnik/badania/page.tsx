import Link from "next/link";
import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/lib/settings";
import { Badania, type Badanie } from "@/components/badania/Badania";

export const metadata = { title: "Badania" };

export default async function BadaniaZawodnika() {
  const ja = await requireOnboarded("athlete");
  const supabase = await createClient();
  const [{ data: zgoda }, { company }] = await Promise.all([supabase.rpc("ma_zgode_zdrowie", { p_user: ja.id }), getAppSettings()]);
  if (!zgoda) {
    return (
      <section className="karta flex flex-col gap-2">
        <h1 className="naglowek">Badania i pliki</h1>
        <p className="m-0 text-sm text-szary">
          Badania to dane o zdrowiu. Aby je dodawać i przeglądać, włącz zgodę na przetwarzanie danych o zdrowiu w{" "}
          <Link href="/zawodnik/konto">Koncie</Link>.
        </p>
      </section>
    );
  }
  const { data: pliki } = await supabase
    .from("athlete_files")
    .select("*")
    .eq("athlete_id", ja.id)
    .order("test_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  return (
    <>
      <h1 className="m-0 text-xl font-extrabold">Badania i pliki</h1>
      <p className="m-0 text-[13px] text-szary">Wyniki badań i testów widzisz Ty i Twój trener.</p>
      <Badania athleteId={ja.id} jaId={ja.id} trener={false} kategorie={company.file_categories ?? ["Inne"]} pliki={(pliki ?? []) as Badanie[]} mozeDodawac />
    </>
  );
}
