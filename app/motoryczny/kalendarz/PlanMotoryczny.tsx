"use client";

import { UwagiPodTreningiem } from "@/components/silownia/UwagiZawodnikow";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { usunMotoryczny, wyslijMotoryczne, zapiszMotoryczny, type Wynik } from "@/app/motoryczny/actions";
import { Tsb } from "@/app/trener/kalendarz/Strefy";
import { Komunikat } from "@/components/Komunikat";
import { EdytorTreningu, type TreningWEdytorze } from "@/components/plan/EdytorTreningu";
import { dataPL, dodajDni, krotkiDzien, numerTygodnia, poniedzialek } from "@/lib/daty";
import { czas, czasGodz, liczbaPL } from "@/lib/format-sport";
import { czyNaglowek, parsujCwiczenia } from "@/lib/plan/cwiczenia";
import type { TydzienObciazenia } from "@/lib/plan/forma";
import { SPORTY_MOTORYCZNE, type TreningMotoryczny } from "@/lib/plan/motoryczny";
import { ocenaWykonania } from "@/lib/plan/strefy-czas";

export type Start = { id: string; name: string; day: string; priority: string | null };
type Osoba = { id: string; nazwa: string };

const OPIS_WYSYLKI = { niewysłany: "Jeszcze niewysłany do intervals.icu", zmieniony: "Zmieniony po wysłaniu – wyślij ponownie", wysłany: "Wysłany do intervals.icu" };
const nowy = (day: string): TreningWEdytorze => ({ name: "", sport: "WeightTraining", description: "", steps: [], exercises: [], day });

/** Plan treningów motorycznych jednego zawodnika na dwa tygodnie. Pozostałe treningi widać tylko jako TSS dnia. */
export function PlanMotoryczny({
  zawodnicy,
  zawodnik,
  dzis,
  tygodnie,
  treningi,
  starty,
}: {
  zawodnicy: Osoba[];
  zawodnik: Osoba;
  dzis: string;
  tygodnie: TydzienObciazenia[];
  treningi: TreningMotoryczny[];
  starty: Start[];
}) {
  const router = useRouter();
  const [edytor, setEdytor] = useState<{ t: TreningWEdytorze; tytul: string } | null>(null);
  const [takzeDla, setTakzeDla] = useState<string[]>([]);
  const [stan, setStan] = useState<Wynik>({});
  const [trwa, start] = useTransition();
  const [zmienia, zmien] = useTransition();
  const pon = tygodnie[0].pon;
  const idz = (z: string, w: string) => zmien(() => router.push(`/motoryczny/kalendarz?z=${z}&w=${w}`, { scroll: false }));
  const akcja = (f: () => Promise<Wynik>) =>
    start(async () => {
      setStan(await f());
      router.refresh();
    });
  const otworz = (t: TreningWEdytorze, tytul: string) => {
    setTakzeDla([]);
    setEdytor({ t, tytul });
  };
  const doEdytora = (t: TreningMotoryczny): TreningWEdytorze => ({
    id: t.id,
    name: t.name,
    sport: t.sport,
    description: t.description,
    steps: t.steps,
    exercises: t.exercises,
    program: t.program && `/motoryczny/silownia?p=${t.program}`,
    duration_secs: t.duration_secs,
    tss_est: t.tss_est,
    day: t.day,
  });
  const terazPon = poniedzialek(dzis);

  return (
    <section className="flex flex-col gap-2" aria-label="Plan treningów motorycznych">
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-okno p-2 shadow-karta">
        <select className="pole w-auto max-w-full font-bold" value={zawodnik.id} onChange={(e) => idz(e.target.value, pon)} aria-label="Zawodnik">
          {zawodnicy.map((z) => (
            <option key={z.id} value={z.id}>
              {z.nazwa}
            </option>
          ))}
        </select>
        <button type="button" className="przycisk-jasny min-h-8 px-2.5" aria-label="Tydzień wcześniej" onClick={() => idz(zawodnik.id, dodajDni(pon, -7))}>
          ‹
        </button>
        <button type="button" className="przycisk-jasny min-h-8 px-2.5" aria-label="Tydzień później" onClick={() => idz(zawodnik.id, dodajDni(pon, 7))}>
          ›
        </button>
        <div role="group" aria-label="Widoczne tygodnie" className="flex rounded-full border border-ramka bg-tlo p-0.5">
          {(
            [
              ["Zeszły i ten", dodajDni(terazPon, -7)],
              ["Ten i następny", terazPon],
            ] as const
          ).map(([nazwa, w]) => (
            <button key={w} type="button" aria-pressed={pon === w} onClick={() => idz(zawodnik.id, w)} className={`min-h-7 rounded-full px-2.5 text-[13px] font-semibold whitespace-nowrap ${pon === w ? "bg-wybrany text-white" : "text-szary"}`}>
              {nazwa}
            </button>
          ))}
        </div>
        <button type="button" className="przycisk min-h-8 px-3" onClick={() => otworz(nowy(pon <= dzis && dzis <= dodajDni(pon, 13) ? dzis : pon), "Nowy trening motoryczny")}>
          + Trening
        </button>
        {(trwa || zmienia) && (
          <span role="status" className="text-[12px] text-szary">
            {zmienia ? "wczytuję plan…" : "zapisuję…"}
          </span>
        )}
        <span className="basis-full text-[12px] text-szary sm:ml-auto sm:basis-auto">Pod datą: TSS dnia ze wszystkich treningów (zrobione / plan).</span>
      </div>
      {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}

      <div className={`flex flex-col gap-2.5 transition-opacity ${zmienia ? "pointer-events-none opacity-40" : ""}`} aria-busy={zmienia}>
        {tygodnie.map((t) => {
          const nd = dodajDni(t.pon, 6);
          const wTyg = treningi.filter((x) => x.day >= t.pon && x.day <= nd);
          const doWyslania = wTyg.filter((x) => x.wysylka !== "wysłany").length;
          const biezacy = t.pon === terazPon;
          return (
            <div key={t.pon} className="flex flex-col gap-px">
              <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-t-xl px-3 py-1 text-[12px] text-white ${biezacy ? "bg-linear-to-r from-[#0a6fb3] to-[#6a4bd8]" : "bg-karta-planu"}`}>
                <span className="font-extrabold">
                  Tydz. {numerTygodnia(t.pon)} · {dataPL(t.pon)} – {dataPL(nd)}
                </span>
                <Tsb dzien={nd} ctl={t.ctl} atl={t.atl} prognoza={t.prognoza} />
                <span>
                  TSS <b>{liczbaPL(t.tss)}</b> / plan {t.plan ? liczbaPL(t.plan) : "—"} · {czasGodz(t.pon > dzis ? t.sekundyPlan : t.sekundy)}
                </span>
                {wTyg.length > 0 && (
                  <button
                    type="button"
                    className={`ml-auto font-bold ${doWyslania ? "rounded-full bg-akcent px-2.5 text-ciemny" : "text-szary"}`}
                    disabled={!doWyslania || trwa}
                    onClick={() => akcja(() => wyslijMotoryczne(zawodnik.id, t.pon))}
                  >
                    {doWyslania ? `wyślij do intervals.icu (${doWyslania})` : "wysłane do intervals.icu"}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-px overflow-hidden rounded-b-xl border border-siatka bg-siatka lg:grid-cols-7">
                {t.dni.map((d) => {
                  const jego = wTyg.filter((x) => x.day === d.day);
                  const zaw = starty.filter((r) => r.day === d.day);
                  return (
                    <div key={d.day} className={`flex min-w-0 flex-col gap-1 p-1.5 lg:min-h-32 ${d.day === dzis ? "bg-blekit/50" : "bg-okno"}`}>
                      <div className="flex items-baseline justify-between gap-1 text-[12px]">
                        <span className={d.day === dzis ? "font-extrabold text-glowny" : "text-szary"}>
                          {krotkiDzien(d.day)} {dataPL(d.day, { day: "numeric", month: "numeric" })}
                        </span>
                        <span className="font-mono text-szary">
                          {d.tss || d.plan ? (
                            <>
                              <b className="text-atrament">{d.day <= dzis ? liczbaPL(d.tss) : "–"}</b> / {d.plan ? liczbaPL(d.plan) : "–"}
                            </>
                          ) : (
                            "wolne"
                          )}
                        </span>
                        <button type="button" className="min-h-6 min-w-6 font-bold text-glowny" aria-label={`Dodaj trening: ${dataPL(d.day)}`} onClick={() => otworz(nowy(d.day), "Nowy trening motoryczny")}>
                          +
                        </button>
                      </div>
                      {zaw.map((r) => (
                        <span key={r.id} className="truncate rounded bg-ostrzezenie-tlo px-1.5 text-[12px] font-bold text-ostrzezenie" title={r.name}>
                          {r.priority ? `${r.priority} · ` : ""}
                          {r.name}
                        </span>
                      ))}
                      {jego.map((x) => (
                        <KartaMotoryczna
                          key={x.id}
                          t={x}
                          otworz={() => otworz(doEdytora(x), "Edytuj trening motoryczny")}
                          kopiuj={() => {
                            const za = dodajDni(x.day, 7);
                            otworz({ ...doEdytora(x), id: null, program: null, day: za <= dodajDni(pon, 20) ? za : x.day }, "Kopia treningu");
                          }}
                          usun={() => confirm(`Usunąć „${x.name}”?`) && akcja(() => usunMotoryczny(x.id))}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {edytor && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={() => setEdytor(null)}>
          <div className="h-full w-full max-w-4xl overflow-y-auto bg-panel p-3 shadow-2xl sm:p-4" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={edytor.tytul}>
            <EdytorTreningu
              key={`${edytor.t.id ?? "nowy"}-${edytor.t.day}`}
              tytul={`${edytor.tytul} · ${zawodnik.nazwa}`}
              poczatek={edytor.t}
              sporty={[...SPORTY_MOTORYCZNE]}
              dni={Array.from({ length: 21 }, (_, i) => dodajDni(pon, i)).map((d) => ({ dzien: d, etykieta: `${krotkiDzien(d)} ${dataPL(d)}` }))}
              zamknij={() => setEdytor(null)}
              zapisz={async (x) => {
                const w = await zapiszMotoryczny({ ...x, id: x.id ?? null, zawodnicy: [zawodnik.id, ...takzeDla], day: x.day ?? dzis });
                setStan(w);
                if (w.ok) router.refresh();
                return w;
              }}
              dodatkowo={
                !edytor.t.id && zawodnicy.length > 1 ? (
                  <fieldset className="m-0 flex flex-wrap gap-x-4 gap-y-1.5 rounded-md border border-ramka px-2.5 py-2 text-sm">
                    <legend className="px-1 text-[12px] font-bold">Dodaj też dla</legend>
                    {zawodnicy
                      .filter((z) => z.id !== zawodnik.id)
                      .map((z) => (
                        <label key={z.id} className="flex items-center gap-1.5">
                          <input type="checkbox" className="size-4 accent-akcent" checked={takzeDla.includes(z.id)} onChange={(e) => setTakzeDla(e.target.checked ? [...takzeDla, z.id] : takzeDla.filter((i) => i !== z.id))} />
                          {z.nazwa}
                        </label>
                      ))}
                  </fieldset>
                ) : null
              }
            />
          </div>
        </div>
      )}
    </section>
  );
}

function KartaMotoryczna({ t, otworz, kopiuj, usun }: { t: TreningMotoryczny; otworz: () => void; kopiuj: () => void; usun: () => void }) {
  const w = t.wykonanie;
  const zrobiony = w && typeof w === "object" ? w : null;
  const stan = zrobiony ? ocenaWykonania({ czas: t.duration_secs, tss: t.tss_est }, zrobiony).stan : w === "pominięty" ? "czerwony" : null;
  const ile = parsujCwiczenia(t.exercises).filter((c) => !czyNaglowek(c)).length;
  return (
    <div className={`relative overflow-hidden rounded-md border py-1 pr-1.5 pl-3 ${stan ? `okienko okienko-${stan}` : "border-ramka bg-karta-planu"}`}>
      <span className="absolute top-0 bottom-0 left-0 w-1.5 bg-[#9B6BFF]" />
      <button type="button" onClick={otworz} className="block w-full text-left">
        <span className="block text-[13px] leading-tight font-bold text-atrament">{t.name}</span>
        <span className="block font-mono text-[12px] text-szary">
          {(zrobiony?.czas ?? t.duration_secs) ? czas(zrobiony?.czas ?? t.duration_secs) : <span className="font-sans text-ostrzezenie">wpisz czas</span>}
          {" · "}
          {(zrobiony?.tss ?? t.tss_est) ? `${liczbaPL(zrobiony?.tss ?? t.tss_est)} TSS` : <span className="font-sans text-ostrzezenie">wpisz TSS</span>}
          {!w && t.wysylka !== "wysłany" && (
            <b className="ml-1 text-glowny" role="img" aria-label={OPIS_WYSYLKI[t.wysylka]} title={OPIS_WYSYLKI[t.wysylka]}>
              ↑
            </b>
          )}
        </span>
        <span className="block text-[12px] text-szary">{t.program ? "program · " : ""}
          {zrobiony ? `zrobiony${zrobiony.silownia ? ` · serie ${zrobiony.silownia.serie}${zrobiony.silownia.zPlanu ? `/${zrobiony.silownia.zPlanu}` : ""}` : ""}` : w === "pominięty" ? "brak wykonania" : ile ? `ćwiczenia: ${ile}` : "bez rozpisanych ćwiczeń"}</span>
      </button>
      {zrobiony?.silownia?.uwagi && <UwagiPodTreningiem uwagi={zrobiony.silownia.uwagi} tytul={t.name} />}
      <span className="flex gap-3 text-[12px] font-bold">
        <button type="button" className="min-h-6 text-glowny" onClick={kopiuj}>
          kopiuj
        </button>
        <button type="button" className="min-h-6 text-ostrzezenie" onClick={usun}>
          usuń
        </button>
      </span>
    </div>
  );
}
