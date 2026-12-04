import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { kwotaPL } from "@/lib/platnosci";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import { zlozProsbe } from "../pakiet/actions";

export const metadata = { title: "Oferty" };

export default async function Oferty() {
  await requireOnboarded("athlete");
  const supabase = await createClient();
  const { data } = await supabase.from("offer_items").select("id, kind, name, description, price").in("kind", ["dodatek", "usluga"]).order("kind").order("sort");
  const grupy = [
    ["dodatek", "Dodatki"],
    ["usluga", "Usługi i wyjazdy"],
  ] as const;
  return (
    <>
      <h1 className="m-0 text-xl font-extrabold">Oferty</h1>
      <p className="m-0 text-[13px] text-szary">Po kliknięciu „Zamów” trener dostaje powiadomienie i zatwierdza zamówienie – wtedy pojawi się płatność w zakładce Pakiet.</p>
      {(data ?? []).length === 0 && <p className="text-sm text-szary">Brak ofert.</p>}
      {grupy.map(([k, n]) => {
        const lista = (data ?? []).filter((o) => o.kind === k);
        if (!lista.length) return null;
        return (
          <section key={k} className="flex flex-col gap-2">
            <h2 className="naglowek">{n}</h2>
            {lista.map((o) => (
              <article key={o.id as string} className="karta flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="m-0 text-base font-extrabold">{o.name as string}</h3>
                  <b className="font-mono whitespace-nowrap">{kwotaPL(o.price as number)}</b>
                </div>
                {o.description && <p className="m-0 text-[13px] whitespace-pre-line text-szary">{o.description as string}</p>}
                <FormularzAkcji akcja={zlozProsbe} przycisk="Zamów" className="flex flex-col gap-1.5">
                  <input type="hidden" name="item_id" value={o.id as string} />
                  <input name="note" className="pole py-1.5" placeholder="Uwagi, np. termin (opcjonalnie)" maxLength={1000} />
                </FormularzAkcji>
              </article>
            ))}
          </section>
        );
      })}
    </>
  );
}
