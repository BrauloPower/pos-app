import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import { KorzysciZgody, SzczegolyZgody } from "@/components/TrescZgody";
import { zgodaWazna, ZGODY } from "@/lib/zgody";
import type { AktualnaZgoda } from "@/lib/types";
import { zapiszMojProfil } from "@/app/trener/ustawienia/actions";
import { zmienZgode } from "./actions";
import { PowiadomieniaPush } from "@/components/PowiadomieniaPush";
import { preferencje } from "@/lib/push";

export const metadata = { title: "Konto" };

export default async function KontoZawodnika() {
  const ja = await requireOnboarded("athlete");
  const ustawienia = await getAppSettings();
  const supabase = await createClient();
  const { data } = await supabase.from("current_consents").select("*").eq("user_id", ja.id);
  const zgody = new Map(((data ?? []) as AktualnaZgoda[]).map((z) => [z.type, zgodaWazna(z)]));
  // poprzednia treść zgody na dane o zdrowiu obowiązuje dalej, prosimy tylko o potwierdzenie nowej
  const doPotwierdzenia = (data ?? []).some((z) => z.type === "health_data" && z.granted) && !zgody.get("health_data");
  const { data: ap } = await supabase.from("athlete_profiles").select("intervals_athlete_id, last_sync_at, sync_error").eq("athlete_id", ja.id).maybeSingle();
  const trenerIntervals = process.env.INTERVALS_COACH_ID || ustawienia.company.intervals_coach_id || null;

  return (
    <>
      <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Konto</h1>

      <PowiadomieniaPush rola={ja.role} prefs={await preferencje(supabase, ja.id)} />

      {modulWidoczny(ustawienia, "platnosci", "zawodnik") && (
        <section className="karta flex flex-col gap-1.5">
          <h2 className="naglowek text-lg">Pakiet</h2>
          <p className="m-0 text-sm text-szary">Twój pakiet, płatności i faktury pojawią się tutaj (Etap 5).</p>
        </section>
      )}

      <section id="intervals" className="karta flex scroll-mt-6 flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="naglowek text-lg">intervals.icu</h2>
          <span className={`znaczek ${ap?.intervals_athlete_id ? "bg-ok-tlo text-ok" : "bg-ostrzezenie-tlo text-ostrzezenie"}`}>
            {ap?.intervals_athlete_id ? "połączono" : "nie połączono"}
          </span>
        </div>
        {ap?.intervals_athlete_id ? (
          <p className="m-0 text-sm text-szary">
            Twoje treningi i wellness trafiają do trenera automatycznie.
            {ap.last_sync_at ? ` Ostatnia synchronizacja: ${new Date(ap.last_sync_at).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "short" })}.` : ""}
          </p>
        ) : (
          <ol className="m-0 flex flex-col gap-2 pl-5 text-sm">
            <li>
              Załóż darmowe konto na{" "}
              <a href="https://intervals.icu" target="_blank" rel="noreferrer" className="font-semibold">
                intervals.icu
              </a>{" "}
              i połącz je z zegarkiem lub licznikiem (Garmin, Wahoo, Coros, Suunto…) w Settings › Connections. Nie łącz przez Stravę –
              treningów ze Stravy trener nie zobaczy.
            </li>
            <li>
              Wejdź w Settings › Coach / Followers i dodaj trenera
              {trenerIntervals ? (
                <>
                  {" "}
                  o identyfikatorze <strong className="font-mono">{trenerIntervals}</strong>
                </>
              ) : null}{" "}
              jako <strong>Coach</strong>.
            </li>
            <li>Gdy trener potwierdzi połączenie, status tutaj zmieni się na „połączono”.</li>
          </ol>
        )}
        {ap?.sync_error ? <p className="m-0 text-xs font-semibold text-ostrzezenie">{ap.sync_error}</p> : null}
        <details className="text-sm">
          <summary className="cursor-pointer font-bold text-glowny">Treningi na zegarku / liczniku i tryb ERG</summary>
          <ol className="mt-2 mb-0 flex flex-col gap-1.5 pl-5">
            <li>
              W intervals.icu wejdź w Settings › <strong>Garmin</strong> i zaznacz <strong>Upload planned workouts</strong> (Wahoo, Coros, Suunto –
              analogicznie w ich sekcji). Treningi z planu na najbliższy tydzień trafią do Garmin Connect, a po synchronizacji – na zegarek
              lub licznik (Edge: Trening › Treningi / Kalendarz).
            </li>
            <li>
              Trenażer w trybie ERG: połącz trenażer z licznikiem (Edge: Czujniki › Trenażer), uruchom trening z kalendarza – licznik sam
              ustawia moc z planu. Najlepiej działają treningi „Rower – trenażer (ERG)” z mocą podaną jedną wartością.
            </li>
            <li>Zmiany planu u trenera aktualizują się w intervals.icu i Garmin Connect automatycznie.</li>
          </ol>
        </details>
      </section>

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

      <section id="zgody" className="karta flex scroll-mt-6 flex-col gap-3">
        <h2 className="naglowek text-lg">Prywatność i zgody</h2>
        {(["health_data", "cycle_phase", "ai"] as const).map((typ) => {
          const stara = typ === "health_data" && doPotwierdzenia;
          const udzielona = zgody.get(typ) === true;
          return (
            <div key={typ} className="flex flex-col gap-2 rounded-2xl bg-tlo-pole p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold">{ZGODY[typ].tytul}</span>
                <span className={`znaczek ${udzielona ? "bg-ok-tlo text-ok" : "bg-tlo text-szary"}`}>
                  {udzielona ? "udzielona" : stara ? "potwierdź nową treść" : "brak"}
                </span>
              </div>
              <KorzysciZgody typ={typ} />
              <p className="m-0 text-xs text-szary">{ZGODY[typ].tresc}</p>
              <SzczegolyZgody typ={typ} />
              {typ === "health_data" && (udzielona || stara) ? (
                <p className="m-0 text-xs font-semibold text-ostrzezenie">
                  Bez tej zgody trener nie będzie widział Twoich danych treningowych i wellness.
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {(stara ? [true, false] : [!udzielona]).map((udziel) => (
                  <form key={String(udziel)} action={zmienZgode}>
                    <input type="hidden" name="typ" value={typ} />
                    <input type="hidden" name="udziel" value={String(udziel)} />
                    <button type="submit" className={udziel ? "przycisk" : "przycisk-jasny"}>
                      {!udziel ? "Wycofaj zgodę" : stara ? "Potwierdzam zgodę" : "Udziel zgody"}
                    </button>
                  </form>
                ))}
              </div>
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
