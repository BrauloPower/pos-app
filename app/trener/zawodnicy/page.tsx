import Link from "next/link";
import { Komunikat } from "@/components/Komunikat";
import { requireOnboarded, imieNazwisko, inicjaly } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DYSCYPLINY } from "@/lib/moduly";
import type { Profil } from "@/lib/types";
import { FormularzZaproszen } from "./FormularzZaproszen";
import { UsunNieaktywowanego } from "./UsunNieaktywowanego";
import { przypiszZawodnikow, wyslijPonownie } from "./actions";

export const metadata = { title: "Zawodnicy" };

const NAZWA_DYSCYPLINY = Object.fromEntries(DYSCYPLINY.map((d) => [d.klucz, d.nazwa]));

function Status({ p }: { p: Pick<Profil, "is_active" | "onboarded_at"> }) {
  if (!p.is_active) return <span className="znaczek bg-[#EEF3F7] text-szary">wyłączone</span>;
  if (!p.onboarded_at) return <span className="znaczek bg-ostrzezenie-tlo text-ostrzezenie">zaproszony</span>;
  return <span className="znaczek bg-[#E4F4EA] text-ok">aktywny</span>;
}

export default async function Zawodnicy({ searchParams }: { searchParams: Promise<{ wyslano?: string; blad?: string; usunieto?: string }> }) {
  await requireOnboarded("head_coach");
  const { wyslano, blad, usunieto } = await searchParams;
  const supabase = await createClient();

  const [{ data: profile }, { data: profileZawodnikow }, { data: przypisania }] = await Promise.all([
    supabase.from("profiles").select("*").in("role", ["athlete", "sc_coach"]).order("last_name", { nullsFirst: false }),
    supabase.from("athlete_profiles").select("athlete_id, sports"),
    supabase.from("sc_assignments").select("sc_coach_id, athlete_id"),
  ]);

  const wszyscy = (profile ?? []) as Profil[];
  const zawodnicy = wszyscy.filter((p) => p.role === "athlete");
  const motoryczni = wszyscy.filter((p) => p.role === "sc_coach");
  const sporty = new Map<string, string[]>(
    ((profileZawodnikow ?? []) as { athlete_id: string; sports: string[] | null }[]).map((a) => [a.athlete_id, a.sports ?? []])
  );
  const listaPrzypisan = (przypisania ?? []) as { sc_coach_id: string; athlete_id: string }[];

  return (
    <>
      {wyslano && <Komunikat rodzaj="ok">Wysłano nowy link logowania na {wyslano}. Link jest ważny 1 godzinę i działa jeden raz.</Komunikat>}
      {blad && <Komunikat rodzaj="blad">{blad}</Komunikat>}
      {usunieto && <Komunikat rodzaj="ok">Usunięto konto {usunieto}. Możesz teraz zaprosić tę osobę od nowa.</Komunikat>}
      <section className="karta flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="naglowek text-2xl">Zawodnicy ({zawodnicy.length})</h1>
          <a href="#zapros" className="text-sm font-semibold">
            Zaproś
          </a>
        </div>
        {zawodnicy.length === 0 ? (
          <p className="m-0 text-sm text-szary">Nie masz jeszcze zawodników. Zaproś ich formularzem poniżej.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="text-left font-mono text-[11px] tracking-[0.06em] text-szary">
                  <th className="border-b border-atrament p-2 font-medium">ZAWODNIK</th>
                  <th className="border-b border-atrament p-2 font-medium">DYSCYPLINY</th>
                  <th className="border-b border-atrament p-2 font-medium">STATUS</th>
                  <th className="border-b border-atrament p-2 font-medium">
                    <span className="sr-only">Akcje</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {zawodnicy.map((z) => (
                  <tr key={z.id} className="border-b border-linia">
                    <td className="px-2 py-[11px]">
                      <Link href={`/trener/zawodnicy/${z.id}`} className="flex items-center gap-2.5 font-bold text-atrament no-underline">
                        <span className="flex size-8 items-center justify-center rounded-full bg-blekit text-xs text-glowny">
                          {inicjaly(z)}
                        </span>
                        <span className="flex flex-col">
                          {imieNazwisko(z)}
                          <span className="text-xs font-normal text-szary">{z.email}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-2 py-[11px] text-szary">
                      {(sporty.get(z.id) ?? []).map((s) => NAZWA_DYSCYPLINY[s] ?? s).join(", ") || "—"}
                    </td>
                    <td className="px-2 py-[11px]">
                      <Status p={z} />
                    </td>
                    <td className="px-2 py-[11px] text-right">
                      {z.onboarded_at ? (
                        <Link href={`/trener/raport/${z.id}`} className="text-sm font-semibold">
                          Raport
                        </Link>
                      ) : null}
                      {z.is_active && !z.onboarded_at ? (
                        <span className="flex justify-end gap-3">
                          <form action={wyslijPonownie}>
                            <input type="hidden" name="user_id" value={z.id} />
                            <button type="submit" className="text-sm font-semibold text-glowny">
                              Wyślij link ponownie
                            </button>
                          </form>
                          <UsunNieaktywowanego id={z.id} email={z.email} />
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="karta flex flex-col gap-4">
        <h2 className="naglowek">Trenerzy motoryczni</h2>
        <p className="m-0 text-sm text-szary">
          Trener motoryczny widzi tylko zaznaczonych zawodników, a u nich wyłącznie: alerty, obciążenie z poprzedniego tygodnia,
          obciążenie zaplanowane i kalendarz zawodów. Nie widzi badań, wellness, płatności, Twojego notatnika ani bazy wiedzy.
        </p>
        {motoryczni.length === 0 ? (
          <p className="m-0 text-sm text-szary">Brak – zaproś trenera motorycznego formularzem poniżej.</p>
        ) : (
          motoryczni.map((m) => {
            const jego = new Set(listaPrzypisan.filter((a) => a.sc_coach_id === m.id).map((a) => a.athlete_id));
            return (
              <form key={m.id} action={przypiszZawodnikow} className="flex flex-col gap-3 rounded-3xl bg-tlo-pole p-4">
                <input type="hidden" name="sc_coach_id" value={m.id} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/trener/zawodnicy/${m.id}`} className="font-bold text-atrament no-underline">
                    {imieNazwisko(m)} <span className="text-xs font-normal text-szary">{m.email}</span>
                  </Link>
                  <span className="flex items-center gap-3">
                    {m.is_active && !m.onboarded_at ? (
                      <button type="submit" formAction={wyslijPonownie} name="user_id" value={m.id} className="text-sm font-semibold text-glowny">
                        Wyślij link ponownie
                      </button>
                    ) : null}
                    {m.is_active && !m.onboarded_at ? <UsunNieaktywowanego id={m.id} email={m.email} wFormularzu /> : null}
                    <Status p={m} />
                  </span>
                </div>
                {zawodnicy.length === 0 ? (
                  <p className="m-0 text-sm text-szary">Brak zawodników do przypisania.</p>
                ) : (
                  <fieldset className="m-0 grid gap-1.5 border-0 p-0 sm:grid-cols-2 lg:grid-cols-3">
                    <legend className="mb-1 text-xs font-semibold text-szary">Przypisani zawodnicy ({jego.size})</legend>
                    {zawodnicy.map((z) => (
                      <label key={z.id} className="flex min-h-9 items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          name="athlete_ids"
                          value={z.id}
                          defaultChecked={jego.has(z.id)}
                          className="size-4 accent-akcent"
                        />
                        {imieNazwisko(z)}
                      </label>
                    ))}
                  </fieldset>
                )}
                <button type="submit" className="przycisk self-start">
                  Zapisz przypisanie
                </button>
              </form>
            );
          })
        )}
      </section>

      <section id="zapros" className="karta flex scroll-mt-6 flex-col gap-3">
        <h2 className="naglowek">Zaproś</h2>
        <p className="m-0 text-sm text-szary">
          Każda osoba dostanie e-mail z linkiem „Dołącz”. Sama wybierze sposób logowania – nie poznasz jej hasła.
        </p>
        <FormularzZaproszen
          zawodnicy={zawodnicy.filter((z) => z.is_active).map((z) => ({ id: z.id, nazwa: imieNazwisko(z) }))}
        />
      </section>
    </>
  );
}
