import Link from "next/link";
import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import { utworzGrupe, zapiszSklad, zmienNazweGrupy } from "./actions";
import { UsunGrupe } from "./UsunGrupe";

export const metadata = { title: "Grupy" };

export default async function Grupy() {
  await requireOnboarded("head_coach");
  const supabase = await createClient();
  const [{ data: grupy }, { data: czl }, { data: osoby }] = await Promise.all([
    supabase.from("chat_groups").select("id, name").order("name"),
    supabase.from("chat_group_members").select("group_id, user_id, is_coach"),
    supabase.from("profiles").select("id, role, first_name, last_name, email").eq("is_active", true).in("role", ["athlete", "sc_coach"]).order("last_name"),
  ]);
  const zawodnicy = (osoby ?? []).filter((o) => o.role === "athlete");
  const trenerzy = (osoby ?? []).filter((o) => o.role === "sc_coach");

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 text-xl font-extrabold">Grupy</h1>
        <Link href="/trener/czat" className="text-sm font-bold">
          ← Czat
        </Link>
      </div>
      <p className="m-0 text-sm text-szary">
        Grupa to kanał od trenera: wiadomość w grupie dostają wszyscy jej członkowie, a odpowiedź zawodnika widzisz tylko Ty (i prowadzący grupę) –
        inni zawodnicy jej nie widzą.
      </p>

      <section className="karta">
        <FormularzAkcji akcja={utworzGrupe} przycisk="Utwórz grupę" className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Nowa grupa</span>
            <input name="name" className="pole" placeholder="np. Kolarze, Triathlon, Siłownia" maxLength={60} required />
          </label>
        </FormularzAkcji>
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        {(grupy ?? []).map((g) => {
          const sklad = (czl ?? []).filter((m) => m.group_id === g.id);
          const jest = (id: string) => sklad.some((m) => m.user_id === id);
          const prowadzi = (id: string) => sklad.some((m) => m.user_id === id && m.is_coach);
          return (
            <section key={g.id as string} className="karta flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <FormularzAkcji akcja={zmienNazweGrupy} przycisk="Zmień nazwę" className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={g.id as string} />
                  <input name="name" className="pole w-56 font-bold" defaultValue={g.name as string} maxLength={60} />
                </FormularzAkcji>
                <UsunGrupe id={g.id as string} nazwa={g.name as string} />
              </div>
              <FormularzAkcji akcja={zapiszSklad} przycisk="Zapisz skład">
                <input type="hidden" name="id" value={g.id as string} />
                {trenerzy.length > 0 && (
                  <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
                    <legend className="etykieta mb-1">Prowadzący (piszą do całej grupy)</legend>
                    {trenerzy.map((t) => (
                      <label key={t.id as string} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="prowadzacy" value={t.id as string} defaultChecked={prowadzi(t.id as string)} className="size-4" />
                        {imieNazwisko(t as never)} <span className="text-[11px] text-szary">trener motoryczny</span>
                      </label>
                    ))}
                  </fieldset>
                )}
                <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
                  <legend className="etykieta mb-1">Zawodnicy ({sklad.filter((m) => !m.is_coach).length})</legend>
                  <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                    {zawodnicy.map((z) => (
                      <label key={z.id as string} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="czlonek" value={z.id as string} defaultChecked={jest(z.id as string)} className="size-4" />
                        {imieNazwisko(z as never)}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </FormularzAkcji>
              <Link href={`/trener/czat?k=g:${g.id}`} className="text-sm font-bold">
                Otwórz czat grupy →
              </Link>
            </section>
          );
        })}
      </div>
    </>
  );
}
