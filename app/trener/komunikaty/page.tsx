import Link from "next/link";
import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import { wyslijKomunikat } from "./actions";
import { WyborOdbiorcow } from "./WyborOdbiorcow";
import { UsunKomunikat } from "./UsunKomunikat";

export const metadata = { title: "Komunikaty" };

export default async function Komunikaty() {
  await requireOnboarded("head_coach");
  const supabase = await createClient();
  const [{ data: grupy }, { data: zawodnicy }, { data: lista }] = await Promise.all([
    supabase.from("chat_groups").select("id, name").order("name"),
    supabase.from("profiles").select("id, first_name, last_name, email").eq("role", "athlete").eq("is_active", true).order("last_name"),
    supabase
      .from("announcements")
      .select("id, title, body, audience, created_at, announcement_recipients(athlete_id, read_at)")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  const nazwa = (id: string) => imieNazwisko(((zawodnicy ?? []).find((z) => z.id === id) ?? { first_name: null, last_name: null, email: "?" }) as never);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 text-xl font-extrabold">Komunikaty</h1>
        <Link href="/trener/czat" className="text-sm font-bold">
          ← Czat
        </Link>
      </div>
      <section className="karta">
        <FormularzAkcji akcja={wyslijKomunikat} przycisk="Wyślij komunikat">
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Tytuł</span>
            <input name="title" className="pole" maxLength={120} required />
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Treść</span>
            <textarea name="body" className="pole min-h-24" maxLength={4000} required />
          </label>
          <WyborOdbiorcow
            grupy={(grupy ?? []).map((g) => ({ id: g.id as string, nazwa: g.name as string }))}
            zawodnicy={(zawodnicy ?? []).map((z) => ({ id: z.id as string, nazwa: imieNazwisko(z as never) }))}
          />
        </FormularzAkcji>
      </section>

      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Wysłane</h2>
        {(lista ?? []).length === 0 && <p className="m-0 text-sm text-szary">Brak komunikatów.</p>}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {(lista ?? []).map((k) => {
            const odb = (k.announcement_recipients ?? []) as { athlete_id: string; read_at: string | null }[];
            const przecz = odb.filter((o) => o.read_at);
            const nie = odb.filter((o) => !o.read_at);
            return (
              <li key={k.id as string} className="rounded-md border border-ramka p-2.5">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <b>{k.title as string}</b>
                  <span className="text-[12px] text-szary">
                    {new Date(k.created_at as string).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "short" })} ·{" "}
                    {k.audience as string}
                  </span>
                  <span className={`znaczek ml-auto ${nie.length ? "bg-ostrzezenie-tlo text-ostrzezenie" : "bg-[#E4F4EA] text-ok"}`}>
                    przeczytało {przecz.length}/{odb.length}
                  </span>
                  <UsunKomunikat id={k.id as string} />
                </div>
                <p className="m-0 mt-1 text-sm whitespace-pre-line">{k.body as string}</p>
                {nie.length > 0 && <p className="m-0 mt-1 text-[12px] text-szary">Nie przeczytali: {nie.map((o) => nazwa(o.athlete_id)).join(", ")}</p>}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
