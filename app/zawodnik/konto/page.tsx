import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import { ZGODY } from "@/lib/zgody";
import type { AktualnaZgoda } from "@/lib/types";
import { zapiszMojProfil } from "@/app/trener/ustawienia/actions";
import { zmienZgode } from "./actions";

export const metadata = { title: "Konto" };

export default async function KontoZawodnika() {
  const ja = await requireOnboarded("athlete");
  const ustawienia = await getAppSettings();
  const supabase = await createClient();
  const { data } = await supabase.from("current_consents").select("*").eq("user_id", ja.id);
  const zgody = new Map(((data ?? []) as AktualnaZgoda[]).map((z) => [z.type, z.granted]));

  return (
    <>
      <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Konto</h1>

      {modulWidoczny(ustawienia, "platnosci", "zawodnik") && (
        <section className="karta flex flex-col gap-1.5">
          <h2 className="naglowek text-lg">Pakiet</h2>
          <p className="m-0 text-sm text-szary">Twój pakiet, płatności i faktury pojawią się tutaj (Etap 5).</p>
        </section>
      )}

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek text-lg">Moje dane</h2>
        <p className="m-0 text-sm text-szary">{ja.email}</p>
        <FormularzAkcji akcja={zapiszMojProfil} przycisk="Zapisz">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Imię
            <input name="first_name" defaultValue={ja.first_name ?? ""} required className="pole" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Nazwisko
            <input name="last_name" defaultValue={ja.last_name ?? ""} required className="pole" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Telefon
            <input name="phone" type="tel" defaultValue={ja.phone ?? ""} className="pole" />
          </label>
        </FormularzAkcji>
      </section>

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek text-lg">Prywatność i zgody</h2>
        {(["health_data", "cycle_phase"] as const).map((typ) => {
          const udzielona = zgody.get(typ) === true;
          return (
            <div key={typ} className="flex flex-col gap-2 rounded-2xl bg-tlo-pole p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold">{ZGODY[typ].tytul}</span>
                <span className={`znaczek ${udzielona ? "bg-[#E4F4EA] text-ok" : "bg-[#EEF3F7] text-szary"}`}>
                  {udzielona ? "udzielona" : "brak"}
                </span>
              </div>
              <p className="m-0 text-xs text-szary">{ZGODY[typ].tresc}</p>
              {typ === "health_data" && udzielona ? (
                <p className="m-0 text-xs font-semibold text-ostrzezenie">
                  Bez tej zgody trener nie będzie widział Twoich danych treningowych i wellness.
                </p>
              ) : null}
              <form action={zmienZgode}>
                <input type="hidden" name="typ" value={typ} />
                <input type="hidden" name="udziel" value={udzielona ? "false" : "true"} />
                <button type="submit" className={udzielona ? "przycisk-jasny" : "przycisk"}>
                  {udzielona ? "Wycofaj zgodę" : "Udziel zgody"}
                </button>
              </form>
            </div>
          );
        })}
      </section>

      <form action="/auth/wyloguj" method="post">
        <button type="submit" className="przycisk-jasny w-full">
          Wyloguj
        </button>
      </form>
    </>
  );
}
