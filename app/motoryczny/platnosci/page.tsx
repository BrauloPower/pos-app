import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dataPL, dodajDni, dzisiaj } from "@/lib/daty";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import type { Profil } from "@/lib/types";
import { dodajTrening1na1 } from "../actions";
import { WycofajTrening } from "./WycofajTrening";

export const metadata = { title: "Płatności" };

// Trener motoryczny: rodzaj pakietu i własne treningi 1/1. Kwot, należności i zaległości baza mu nie zwraca.
export default async function PlatnosciMotorycznego() {
  await requireOnboarded("sc_coach");
  const supabase = await createClient();
  const dzis = dzisiaj();
  const [{ data }, { data: pakiety }, { data: uslugi }, { data: moje }] = await Promise.all([
    supabase.from("profiles").select("id, first_name, last_name, email").eq("role", "athlete").eq("is_active", true).order("last_name"),
    supabase.rpc("sc_pakiety"),
    supabase.rpc("sc_uslugi_1na1"),
    supabase.rpc("moje_treningi_1na1"),
  ]);
  const zawodnicy = (data ?? []) as Pick<Profil, "id" | "first_name" | "last_name" | "email">[];
  const rodzaje = (pakiety ?? []) as { athlete_id: string; rodzaj: string | null }[];
  const pozycje = (uslugi ?? []) as { id: string; name: string }[];
  const treningi = (moje ?? []) as { id: string; athlete_id: string; training_day: string; title: string; wycofany: boolean }[];
  const nazwa = (id: string) => {
    const z = zawodnicy.find((x) => x.id === id);
    return z ? imieNazwisko(z) : "zawodnik";
  };

  return (
    <>
      <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Płatności</h1>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <section className="karta flex flex-col gap-2">
          <h2 className="naglowek">Pakiety zawodników</h2>
          {zawodnicy.length === 0 && <p className="m-0 text-sm text-szary">Trener główny nie przypisał Ci jeszcze zawodników.</p>}
          <ul className="m-0 flex list-none flex-col p-0">
            {zawodnicy.map((z) => {
              const jego = rodzaje.filter((r) => r.athlete_id === z.id);
              return (
                <li key={z.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-linia py-2 first:border-t-0">
                  <span className="font-bold">{imieNazwisko(z)}</span>
                  <span className="flex flex-wrap gap-1">
                    {jego.map((r, i) => (
                      <span key={i} className={`znaczek ${r.rodzaj ? "bg-blekit text-glowny" : "bg-tlo text-szary"}`}>
                        {r.rodzaj ?? "rodzaj nieustawiony"}
                      </span>
                    ))}
                    {jego.length === 0 && <span className="text-[13px] text-szary">bez pakietu</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="karta flex flex-col gap-2">
          <h2 className="naglowek">Trening 1/1 do zapłaty</h2>
          {pozycje.length === 0 ? (
            <p className="m-0 text-sm text-szary">Trener główny nie ustawił jeszcze ceny treningu 1/1.</p>
          ) : zawodnicy.length === 0 ? null : (
            <>
              <p className="m-0 text-sm text-szary">Cena pochodzi z cennika trenera głównego. Zawodnik i trener główny zobaczą płatność od razu.</p>
              <FormularzAkcji akcja={dodajTrening1na1} przycisk="Dodaj do zapłaty" className="grid gap-2 sm:grid-cols-2">
                <label className="flex flex-col gap-0.5">
                  <span className="etykieta">Zawodnik</span>
                  <select name="athlete_id" className="pole" required defaultValue="">
                    <option value="">Wybierz…</option>
                    {zawodnicy.map((z) => (
                      <option key={z.id} value={z.id}>
                        {imieNazwisko(z)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="etykieta">Dzień treningu</span>
                  <input name="day" type="date" className="pole" required defaultValue={dzis} min={dodajDni(dzis, -60)} max={dodajDni(dzis, 60)} />
                </label>
                {pozycje.length === 1 ? (
                  <input type="hidden" name="item_id" value={pozycje[0].id} />
                ) : (
                  <label className="flex flex-col gap-0.5 sm:col-span-2">
                    <span className="etykieta">Rodzaj treningu</span>
                    <select name="item_id" className="pole" required>
                      {pozycje.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </FormularzAkcji>
            </>
          )}

          {treningi.length > 0 && (
            <>
              <h3 className="m-0 mt-2 text-sm font-bold">Dodane przez Ciebie</h3>
              <ul className="m-0 flex list-none flex-col p-0">
                {treningi.map((t) => (
                  <li key={t.id} className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-linia py-1.5 text-sm first:border-t-0 ${t.wycofany ? "text-szary line-through" : ""}`}>
                    <span className="font-mono">{dataPL(t.training_day, { day: "numeric", month: "numeric", year: "numeric" })}</span>
                    <b className="min-w-0 flex-1">{nazwa(t.athlete_id)}</b>
                    {t.wycofany ? <span className="no-underline">wycofany</span> : <WycofajTrening id={t.id} opis={`${nazwa(t.athlete_id)}, ${dataPL(t.training_day)}`} />}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </>
  );
}
