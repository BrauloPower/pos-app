import Link from "next/link";
import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import { zapiszProgi, zapiszWskazniki } from "../intervals-actions";

export const metadata = { title: "Progi alertów i wskaźniki" };

type Regula = { key: string; name: string; enabled: boolean; threshold: number | null; unit: string | null; description: string | null; for_sc: boolean };
type Wskaznik = { key: string; name: string; category: string; sport: string | null; show_coach: boolean; show_athlete: boolean; show_dashboard: boolean };

export default async function ProgiAlertow() {
  await requireOnboarded("head_coach");
  const supabase = await createClient();
  const [{ data: reguly }, { data: wskazniki }] = await Promise.all([
    supabase.from("alert_rules").select("*").order("sort"),
    supabase.from("metrics").select("*").order("sort"),
  ]);
  const kategorie = new Map<string, Wskaznik[]>();
  for (const w of (wskazniki ?? []) as Wskaznik[]) kategorie.set(w.category, [...(kategorie.get(w.category) ?? []), w]);

  return (
    <>
      <Link href="/trener/ustawienia" className="text-sm font-semibold">
        ← Ustawienia
      </Link>

      <section className="karta flex flex-col gap-3">
        <h1 className="naglowek text-2xl">Progi alertów</h1>
        <p className="m-0 text-sm text-szary">
          Alerty pojawiają się w „Sygnałach” na pulpicie i na górze raportów. Kolumna „Trener motoryczny” decyduje, czy alert widzi
          też trener motoryczny u przypisanych zawodników (nigdy nie widzi alertów z wellness).
        </p>
        <FormularzAkcji akcja={zapiszProgi} przycisk="Zapisz progi">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="text-left font-mono text-[11px] tracking-[0.06em] text-szary">
                  <th className="border-b border-atrament p-2 font-medium">ALERT</th>
                  <th className="border-b border-atrament p-2 font-medium">PRÓG</th>
                  <th className="border-b border-atrament p-2 text-center font-medium">WŁĄCZONY</th>
                  <th className="border-b border-atrament p-2 text-center font-medium">TRENER MOTORYCZNY</th>
                </tr>
              </thead>
              <tbody>
                {((reguly ?? []) as Regula[]).map((r) => {
                  const wellness = ["hrv_dev", "weight_dev", "sleep", "wellness_subjective", "decoupling"].includes(r.key);
                  return (
                    <tr key={r.key} className="border-b border-linia">
                      <td className="p-2">
                        <span className="font-bold">{r.name}</span>
                        <span className="block text-xs text-szary">{r.description}</span>
                      </td>
                      <td className="p-2">
                        <label className="flex items-center gap-2">
                          <input
                            name={`${r.key}.threshold`}
                            defaultValue={r.threshold ?? ""}
                            inputMode="decimal"
                            className="pole w-20 py-2 text-right font-mono"
                            aria-label={`Próg: ${r.name}`}
                          />
                          <span className="text-xs text-szary">{r.unit}</span>
                        </label>
                      </td>
                      <td className="p-2 text-center">
                        <input type="checkbox" name={`${r.key}.enabled`} defaultChecked={r.enabled} className="size-5 accent-akcent" aria-label={`Włączony: ${r.name}`} />
                      </td>
                      <td className="p-2 text-center">
                        {wellness ? (
                          <span className="text-xs text-szary">nie</span>
                        ) : (
                          <input type="checkbox" name={`${r.key}.for_sc`} defaultChecked={r.for_sc} className="size-5 accent-akcent" aria-label={`Widzi trener motoryczny: ${r.name}`} />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </FormularzAkcji>
      </section>

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek">Wskaźniki w raportach</h2>
        <p className="m-0 text-sm text-szary">Wstępnie ustawione według arkusza „Lista wskaźników”. Zmiana działa od razu.</p>
        <FormularzAkcji akcja={zapiszWskazniki} przycisk="Zapisz wskaźniki">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="text-left font-mono text-[11px] tracking-[0.06em] text-szary">
                  <th className="border-b border-atrament p-2 font-medium">WSKAŹNIK</th>
                  <th className="border-b border-atrament p-2 text-center font-medium">RAPORT TRENERA</th>
                  <th className="border-b border-atrament p-2 text-center font-medium">RAPORT ZAWODNIKA</th>
                  <th className="border-b border-atrament p-2 text-center font-medium">PULPIT</th>
                </tr>
              </thead>
              <tbody>
                {[...kategorie].map(([kat, lista]) => [
                  <tr key={kat}>
                    <td colSpan={4} className="pt-4 pb-1 font-mono text-[11px] tracking-[0.08em] text-szary uppercase">
                      {kat}
                    </td>
                  </tr>,
                  ...lista.map((w) => (
                    <tr key={w.key} className="border-b border-linia">
                      <td className="p-2">
                        <span className="font-semibold">{w.name}</span>
                        {w.sport ? <span className="block text-xs text-szary">{w.sport}</span> : null}
                      </td>
                      {(["coach", "athlete", "dashboard"] as const).map((dla) => (
                        <td key={dla} className="p-2 text-center">
                          <input
                            type="checkbox"
                            name={`${w.key}.${dla}`}
                            defaultChecked={dla === "coach" ? w.show_coach : dla === "athlete" ? w.show_athlete : w.show_dashboard}
                            className="size-5 accent-akcent"
                            aria-label={`${w.name} – ${dla === "coach" ? "raport trenera" : dla === "athlete" ? "raport zawodnika" : "pulpit"}`}
                          />
                        </td>
                      ))}
                    </tr>
                  )),
                ])}
              </tbody>
            </table>
          </div>
        </FormularzAkcji>
      </section>
    </>
  );
}
