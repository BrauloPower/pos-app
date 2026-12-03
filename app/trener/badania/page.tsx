import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/lib/settings";
import { Badania, type Badanie } from "@/components/badania/Badania";

export const metadata = { title: "Badania" };

export default async function BadaniaTrenera({ searchParams }: { searchParams: Promise<{ z?: string }> }) {
  const ja = await requireOnboarded("head_coach");
  const { z } = await searchParams;
  const supabase = await createClient();
  const [{ data: zawodnicy }, { company }] = await Promise.all([
    supabase.from("profiles").select("id, first_name, last_name, email").eq("role", "athlete").eq("is_active", true).order("last_name"),
    getAppSettings(),
  ]);
  const wybrany = (zawodnicy ?? []).find((x) => x.id === z) ?? zawodnicy?.[0];
  const { data: pliki } = wybrany
    ? await supabase.from("athlete_files").select("*").eq("athlete_id", wybrany.id).order("test_date", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false })
    : { data: [] };

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 text-xl font-extrabold">Badania i pliki</h1>
        <form action="/trener/badania" className="flex gap-1">
          <select name="z" defaultValue={wybrany?.id as string} className="pole w-auto min-w-48 py-1.5" aria-label="Zawodnik">
            {(zawodnicy ?? []).map((x) => (
              <option key={x.id as string} value={x.id as string}>
                {imieNazwisko(x as never)}
              </option>
            ))}
          </select>
          <button type="submit" className="przycisk-jasny">
            Pokaż
          </button>
        </form>
      </div>
      <p className="m-0 text-[13px] text-szary">Badania widzisz tylko Ty i zawodnik. Trener motoryczny nie ma do nich dostępu.</p>
      {wybrany ? (
        <Badania
          key={wybrany.id as string}
          athleteId={wybrany.id as string}
          jaId={ja.id}
          trener
          kategorie={company.file_categories ?? ["Inne"]}
          pliki={(pliki ?? []) as Badanie[]}
          mozeDodawac
        />
      ) : (
        <p className="text-sm text-szary">Brak zawodników.</p>
      )}
    </>
  );
}
