import { requireOnboarded, imieNazwisko, inicjaly } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Profil } from "@/lib/types";

export const metadata = { title: "Moi zawodnicy" };

export default async function MoiZawodnicy() {
  const ja = await requireOnboarded("sc_coach");
  const supabase = await createClient();
  // RLS zwraca wyłącznie zawodników przypisanych przez trenera głównego.
  const { data } = await supabase
    .from("profiles")
    .select("id, first_name, last_name, email, is_active")
    .eq("role", "athlete")
    .eq("is_active", true)
    .order("last_name");
  const zawodnicy = (data ?? []) as Pick<Profil, "id" | "first_name" | "last_name" | "email">[];

  return (
    <>
      <header className="relative flex flex-col gap-2 overflow-hidden rounded-[28px] bg-glowny p-[30px] text-white">
        <span className="font-mono text-xs tracking-[0.08em] text-blekit-jasny">TRENER MOTORYCZNY</span>
        <h1 className="m-0 text-[34px] leading-[1.05] font-extrabold tracking-[-0.03em]">
          Cześć{ja.first_name ? `, ${ja.first_name}` : ""}
        </h1>
        <span className="text-[15px] text-[#E3F4FC]">Masz {zawodnicy.length} przypisanych zawodników</span>
      </header>

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek">Moi zawodnicy</h2>
        {zawodnicy.length === 0 ? (
          <p className="m-0 text-sm text-szary">Trener główny nie przypisał Ci jeszcze zawodników.</p>
        ) : (
          <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {zawodnicy.map((z) => (
              <li key={z.id} className="flex items-center gap-3 rounded-3xl bg-tlo-pole p-3.5">
                <span className="flex size-10 items-center justify-center rounded-full bg-blekit text-sm font-bold text-glowny">
                  {inicjaly(z)}
                </span>
                <span className="font-bold">{imieNazwisko(z)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 text-xs text-szary">
          Alerty, obciążenie z poprzedniego tygodnia, obciążenie zaplanowane i kalendarz zawodów pojawią się w kolejnych
          etapach. Import treningów z Excela – Etap 6.
        </p>
      </section>
    </>
  );
}
