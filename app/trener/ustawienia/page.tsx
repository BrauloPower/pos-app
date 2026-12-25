import Link from "next/link";
import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { intervalsSkonfigurowane } from "@/lib/intervals/client";
import { KartaIntervals } from "./KartaIntervals";
import { getAppSettings } from "@/lib/settings";
import { MODULY } from "@/lib/moduly";
import { Logo } from "@/components/Logo";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import type { DaneFirmy } from "@/lib/types";
import { PowiadomieniaPush } from "@/components/PowiadomieniaPush";
import { preferencje } from "@/lib/push";
import { wgrajLogo, zapiszFirme, zapiszModuly, zapiszMojProfil, zapiszTagiNotatki, zapiszKategoriePlikow, zapiszZasadySilowni } from "./actions";
import { zasadyProgresji } from "@/lib/silownia/trening";
import { liczba } from "@/lib/silownia/programy";

export const metadata = { title: "Ustawienia" };

const POLA: { k: Exclude<keyof DaneFirmy, "weekly_note_tags" | "file_categories" | "platnosci" | "ai" | "silownia">; l: string; typ?: string; podp?: string }[] = [
  { k: "name", l: "Pełna nazwa (w aplikacji)" },
  { k: "short_name", l: "Krótka nazwa", podp: "Pod ikoną na telefonie i w menu" },
  { k: "app_description", l: "Opis na ekranie logowania" },
  { k: "legal_name", l: "Nazwa do faktur" },
  { k: "nip", l: "NIP" },
  { k: "address", l: "Adres" },
  { k: "email", l: "E-mail kontaktowy", typ: "email" },
  { k: "phone", l: "Telefon", typ: "tel" },
  { k: "bank_account", l: "Numer konta do przelewów" },
  { k: "terms_url", l: "Link do regulaminu", typ: "url", podp: "https://…" },
  { k: "privacy_url", l: "Link do polityki prywatności", typ: "url", podp: "https://…" },
];

export default async function Ustawienia() {
  const ja = await requireOnboarded("head_coach");
  const { company, modules } = await getAppSettings();
  const zasady = zasadyProgresji(company.silownia);
  const supabase = await createClient();
  const [{ data: zaw }, { data: ostatni }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, first_name, last_name, email, athlete_profiles(intervals_athlete_id, intervals_name, last_sync_at, sync_error)")
      .eq("role", "athlete")
      .eq("is_active", true)
      .order("last_name"),
    supabase.from("sync_log").select("finished_at").not("finished_at", "is", null).order("id", { ascending: false }).limit(1),
  ]);
  type Ap = { intervals_athlete_id: string | null; intervals_name: string | null; last_sync_at: string | null; sync_error: string | null };
  const zawodnicyIntervals = (zaw ?? []).map((z) => {
    const apRaw = (z as { athlete_profiles: Ap | Ap[] | null }).athlete_profiles;
    const ap = Array.isArray(apRaw) ? apRaw[0] : apRaw;
    return {
      id: z.id as string,
      nazwa: imieNazwisko(z as { first_name: string | null; last_name: string | null; email: string }),
      email: z.email as string,
      iid: ap?.intervals_athlete_id ?? null,
      iname: ap?.intervals_name ?? null,
      ostatnio: ap?.last_sync_at ?? null,
      blad: ap?.sync_error ?? null,
    };
  });

  return (
    <>
      <h1 className="m-0 text-[28px] font-extrabold tracking-[-0.03em]">Ustawienia</h1>

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek">Twój profil</h2>
        <FormularzAkcji akcja={zapiszMojProfil} przycisk="Zapisz profil">
          <div className="grid gap-3 sm:grid-cols-3">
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
          </div>
        </FormularzAkcji>
      </section>

      <section className="karta flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="naglowek">intervals.icu</h2>
          <Link href="/trener/ustawienia/alerty" className="text-sm font-semibold">
            Progi alertów i wskaźniki w raportach →
          </Link>
        </div>
        <p className="m-0 text-sm text-szary">
          Zawodnik musi w intervals.icu przyjąć Cię jako trenera (instrukcję widzi w aplikacji, w zakładce Konto). Jeśli jego e-mail
          w intervals.icu jest taki sam jak w zaproszeniu, aplikacja połączy go sama przy najbliższej synchronizacji. Pozostałych
          połączysz ręcznie: wczytaj listę, sprawdź dopasowanie i zapisz. Dane odświeżają się automatycznie co 30 minut po wdrożeniu aplikacji.
        </p>
        <KartaIntervals
          skonfigurowane={intervalsSkonfigurowane()}
          zawodnicy={zawodnicyIntervals}
          ostatniaSynchronizacja={(ostatni?.[0]?.finished_at as string | undefined) ?? null}
        />
      </section>

      <section className="karta flex flex-col gap-4">
        <h2 className="naglowek">Dane firmy</h2>
        <div className="flex flex-wrap items-center gap-4">
          <Logo url={company.logo_url} nazwa={company.name} rozmiar={72} />
          <FormularzAkcji akcja={wgrajLogo} przycisk="Zmień logo" className="flex flex-wrap items-center gap-3">
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Nowe logo (PNG, JPG, WEBP · do 2 MB)
              <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="text-sm" />
            </label>
          </FormularzAkcji>
        </div>
        <FormularzAkcji akcja={zapiszFirme} przycisk="Zapisz dane firmy">
          <div className="grid gap-3 sm:grid-cols-2">
            {POLA.map((p) => (
              <label key={p.k} className="flex flex-col gap-1.5 text-sm font-semibold">
                {p.l}
                <input
                  name={p.k}
                  type={p.typ ?? "text"}
                  defaultValue={company[p.k] ?? ""}
                  required={p.k === "name"}
                  placeholder={p.podp}
                  className="pole"
                />
              </label>
            ))}
          </div>
        </FormularzAkcji>
      </section>

      <PowiadomieniaPush rola={ja.role} prefs={await preferencje(supabase, ja.id)} />

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek">Notatka tygodniowa</h2>
        <p className="m-0 text-sm text-szary">
          Podpowiedzi do pytania „plany na kolejny tydzień” – zawodnik zaznacza je jednym kliknięciem. Jedna w linii.
        </p>
        <FormularzAkcji akcja={zapiszTagiNotatki} przycisk="Zapisz podpowiedzi">
          <textarea name="tagi" className="pole min-h-28" defaultValue={(company.weekly_note_tags ?? []).join("\n")} />
        </FormularzAkcji>
      </section>

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek">Kategorie badań i plików</h2>
        <FormularzAkcji akcja={zapiszKategoriePlikow} przycisk="Zapisz kategorie">
          <textarea name="kategorie" className="pole min-h-28" defaultValue={(company.file_categories ?? []).join("\n")} />
        </FormularzAkcji>
      </section>

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek">Trening siłowy: podpowiedź ciężaru</h2>
        <p className="m-0 text-sm text-szary">
          Zawodnik dodaje co trening jedno powtórzenie, a po dojściu do górnej granicy wraca do dolnej z większym ciężarem. Ciężar wpisany w programie ma pierwszeństwo.
        </p>
        <FormularzAkcji akcja={zapiszZasadySilowni} przycisk="Zapisz zasady">
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["krok_gorna", "Górna część ciała, wzrost (kg)", zasady.gorna],
                ["krok_dolna", "Dolna część ciała, wzrost (kg)", zasady.dolna],
                ["zapas", "Pierwszy raz: powtórzenia w zapasie", zasady.zapas],
              ] as const
            ).map(([nazwa, etykieta, wartosc]) => (
              <label key={nazwa} className="flex flex-col justify-between gap-1.5 text-sm font-semibold">
                {etykieta}
                <input name={nazwa} inputMode="decimal" className="pole" defaultValue={liczba(wartosc)} />
              </label>
            ))}
          </div>
        </FormularzAkcji>
      </section>

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek">Moduły i okienka</h2>
        <p className="m-0 text-sm text-szary">
          Zdecyduj, które sekcje widzisz w panelu i które widzi zawodnik w aplikacji. Zmiana działa od razu dla wszystkich.
        </p>
        <FormularzAkcji akcja={zapiszModuly} przycisk="Zapisz moduły">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-[13px] text-szary">
                  <th className="border-b border-ramka p-2 font-medium">Moduł</th>
                  <th className="border-b border-ramka p-2 text-center font-medium">Panel trenera</th>
                  <th className="border-b border-ramka p-2 text-center font-medium">Aplikacja zawodnika</th>
                </tr>
              </thead>
              <tbody>
                {MODULY.map((m) => (
                  <tr key={m.klucz} className="border-b border-linia">
                    <td className="p-2">
                      <span className="font-bold">{m.nazwa}</span>
                      <span className="block text-xs text-szary">{m.opis}</span>
                    </td>
                    {(["trener", "zawodnik"] as const).map((dla) => (
                      <td key={dla} className="p-2 text-center">
                        <input
                          type="checkbox"
                          name={`${m.klucz}.${dla}`}
                          defaultChecked={modules[m.klucz]?.[dla] ?? true}
                          aria-label={`${m.nazwa} – ${dla === "trener" ? "panel trenera" : "aplikacja zawodnika"}`}
                          className="size-5 accent-akcent"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </FormularzAkcji>
      </section>
    </>
  );
}
