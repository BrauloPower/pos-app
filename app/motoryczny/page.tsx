import Link from "next/link";
import { requireOnboarded, imieNazwisko, inicjaly } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dataPL, dodajDni, dzisiaj, numerTygodnia, poniedzialek } from "@/lib/daty";
import { czasGodz, liczbaPL } from "@/lib/format-sport";
import { UwagiBezOdpowiedzi } from "@/components/silownia/UwagiZawodnikow";
import { uwagiBezOdpowiedzi } from "@/lib/silownia/ocena-serwer";
import { doliczSesje } from "@/lib/silownia/wyniki";
import { wykonaniaSilowe } from "@/lib/silownia/wyniki-serwer";
import { formaTeraz, stanFormy, tygodnieObciazenia, type FormaDnia, type ObciazenieDnia } from "@/lib/plan/forma";
import type { Profil } from "@/lib/types";

export const metadata = { title: "Moi zawodnicy" };

const TYGODNI = 6; // pięć poprzednich i bieżący
const zeZnakiem = (x: number) => `${x > 0 ? "+" : ""}${liczbaPL(x)}`;

// Trener motoryczny widzi samo obciążenie: bez treningów, komentarzy i wellness (pilnują tego funkcje i RLS w bazie).
export default async function MoiZawodnicy() {
  const ja = await requireOnboarded("sc_coach");
  const supabase = await createClient();
  const dzis = dzisiaj();
  const pon = poniedzialek(dzis);
  const od = dodajDni(pon, -7 * (TYGODNI - 1));
  const pony = Array.from({ length: TYGODNI }, (_, i) => dodajDni(od, 7 * i));

  const [{ data }, { data: obc }, { data: forma }, { data: alerty }, silownia, uwagi] = await Promise.all([
    supabase.from("profiles").select("id, first_name, last_name, email").eq("role", "athlete").eq("is_active", true).order("last_name"),
    supabase.rpc("load_by_day", { p_from: od, p_to: dodajDni(pon, 6) }),
    supabase.rpc("sc_forma", { p_from: dodajDni(od, -1), p_to: dzis }),
    supabase.from("alerts").select("id, athlete_id, day, title, detail, severity").is("resolved_at", null).gte("day", dodajDni(dzis, -14)).order("day", { ascending: false }),
    wykonaniaSilowe(supabase, { od, do: dodajDni(pon, 6) }),
    uwagiBezOdpowiedzi(supabase),
  ]);
  const obciazenie = doliczSesje((obc ?? []) as ObciazenieDnia[], silownia.values());
  const zawodnicy = (data ?? []) as Pick<Profil, "id" | "first_name" | "last_name" | "email">[];

  return (
    <>
      <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Cześć{ja.first_name ? `, ${ja.first_name}` : ""}</h1>

      {uwagi.length > 0 && (
        <section id="uwagi" className="karta flex scroll-mt-20 flex-col gap-3">
          <h2 className="naglowek">Uwagi zawodników bez odpowiedzi</h2>
          <UwagiBezOdpowiedzi uwagi={uwagi} baza="/motoryczny" />
        </section>
      )}

      {zawodnicy.length === 0 && (
        <p className="karta m-0 text-sm text-szary">Trener główny nie przypisał Ci jeszcze zawodników.</p>
      )}
      <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        {zawodnicy.map((z) => {
          const f = ((forma ?? []) as FormaDnia[]).filter((x) => x.athlete_id === z.id);
          const tygodnie = tygodnieObciazenia(obciazenie.filter((x) => x.athlete_id === z.id), f, pony, dzis);
          const teraz = formaTeraz(f, dzis);
          const stan = teraz ? stanFormy(Math.round(teraz.tsb)) : null;
          return (
            <section key={z.id} className="karta flex min-w-0 flex-col gap-2.5" aria-label={imieNazwisko(z)}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blekit text-xs font-bold text-glowny">{inicjaly(z)}</span>
                <h2 className="naglowek min-w-0 flex-1 truncate">{imieNazwisko(z)}</h2>
                <Link href={`/motoryczny/kalendarz?z=${z.id}`} className="przycisk-jasny min-h-8 px-3">
                  Zaplanuj trening
                </Link>
              </div>
              {teraz && stan ? (
                <p className="m-0 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
                  <span>
                    TSB{" "}
                    <b className="text-xl" style={{ color: stan.kolor }}>
                      {zeZnakiem(teraz.tsb)}
                    </b>{" "}
                    <span className="text-szary">{stan.nazwa}</span>
                  </span>
                  <span className="text-szary">
                    CTL <b className="text-atrament">{liczbaPL(teraz.ctl)}</b>
                  </span>
                  <span className="text-szary">
                    ATL <b className="text-atrament">{liczbaPL(teraz.atl)}</b>
                  </span>
                  <span className="text-[12px] text-szary">{teraz.day === dzis ? "dziś" : dataPL(teraz.day)}</span>
                </p>
              ) : (
                <p className="m-0 text-sm text-szary">Brak danych o formie.</p>
              )}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr className="text-right text-[12px] text-szary">
                      <th className="border-b border-ramka py-1 pr-2 text-left font-medium">Tydzień</th>
                      <th className="border-b border-ramka px-1.5 py-1 font-medium">TSS</th>
                      <th className="border-b border-ramka px-1.5 py-1 font-medium">Plan</th>
                      <th className="border-b border-ramka px-1.5 py-1 font-medium">Czas</th>
                      <th className="border-b border-ramka px-1.5 py-1 font-medium">CTL</th>
                      <th className="border-b border-ramka px-1.5 py-1 font-medium">ATL</th>
                      <th className="border-b border-ramka py-1 pl-1.5 font-medium">TSB nd</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tygodnie.map((t) => (
                      <tr key={t.pon} className={`border-b border-linia text-right font-mono last:border-b-0 ${t.pon === pon ? "font-bold" : ""}`}>
                        <td className="py-1 pr-2 text-left whitespace-nowrap">
                          {numerTygodnia(t.pon)} <span className="font-sans text-[12px] font-normal text-szary">{t.pon === pon ? "ten tydzień" : dataPL(t.pon, { day: "numeric", month: "numeric" })}</span>
                        </td>
                        <td className="px-1.5 py-1">{liczbaPL(t.tss)}</td>
                        <td className="px-1.5 py-1 text-szary">{t.plan ? liczbaPL(t.plan) : "—"}</td>
                        <td className="px-1.5 py-1 whitespace-nowrap">{czasGodz(t.sekundy)}</td>
                        <td className="px-1.5 py-1">{liczbaPL(t.ctl)}</td>
                        <td className="px-1.5 py-1">{liczbaPL(t.atl)}</td>
                        <td className="py-1 pl-1.5" title={t.prognoza ? "Prognoza z zaplanowanego TSS" : undefined} style={t.tsb === null ? undefined : { color: stanFormy(Math.round(t.tsb)).kolor }}>
                          {t.tsb === null ? "—" : zeZnakiem(t.tsb)}
                          {t.prognoza ? "*" : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>
      {zawodnicy.length > 0 && <p className="m-0 text-[12px] text-szary">* prognoza na niedzielę z zaplanowanego TSS</p>}

      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Alerty</h2>
        {(alerty ?? []).length === 0 ? (
          <p className="m-0 text-sm text-szary">Brak alertów u Twoich zawodników.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {(alerty ?? []).map((a) => (
              <li key={a.id as number} className="grid grid-cols-[4px_1fr] gap-3 border-t border-linia py-2.5 first:border-t-0">
                <span className={`rounded-sm ${a.severity === "warn" ? "bg-ostrzezenie-jasny" : "bg-akcent"}`} />
                <span className="flex flex-col gap-0.5">
                  <span className="text-[13px] font-semibold text-ostrzezenie">{a.title as string}</span>
                  <span className="text-sm font-bold">{imieNazwisko(zawodnicy.find((z) => z.id === a.athlete_id) ?? { first_name: null, last_name: null, email: "" })}</span>
                  <span className="text-[13px] text-szary">
                    {a.detail as string} · {dataPL(a.day as string)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
