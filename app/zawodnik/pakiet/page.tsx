import Link from "next/link";
import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dzisiaj } from "@/lib/daty";
import { kwotaPL, nazwaMiesiaca, zaleglosc } from "@/lib/platnosci";
import { stripeSkonfigurowany } from "@/lib/stripe";
import { Komunikat } from "@/components/Komunikat";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import { Naleznosci } from "@/components/platnosci/Naleznosci";
import { zapiszDaneFaktury, zlozProsbe } from "./actions";
import { WylaczAutomat, AnulujProsbe } from "./Przyciski";

export const metadata = { title: "Pakiet" };

const METODA: Record<string, string> = { stripe: "online", przelew: "przelew", gotowka: "gotówka", inna: "inna" };

export default async function Pakiet({ searchParams }: { searchParams: Promise<{ oplacono?: string }> }) {
  const ja = await requireOnboarded("athlete");
  const { oplacono } = await searchParams;
  const supabase = await createClient();
  const dzis = dzisiaj();
  const [{ data: plan }, { data: otwarte }, { data: historia }, { data: pakiety }, { data: prosby }, online, zal] = await Promise.all([
    supabase.from("athlete_billing").select("*, offer_items(name, description, price)").eq("athlete_id", ja.id).maybeSingle(),
    supabase.from("charges").select("id, title, amount, due_date").eq("athlete_id", ja.id).eq("status", "oczekuje").order("due_date"),
    supabase.from("charges").select("id, title, amount, paid_at, paid_method, invoice_url").eq("athlete_id", ja.id).eq("status", "oplacona").order("paid_at", { ascending: false }).limit(24),
    supabase.from("offer_items").select("id, name, price, description").eq("kind", "pakiet").order("sort"),
    supabase.from("orders").select("id, kind, item_name, status, coach_note, created_at").eq("athlete_id", ja.id).order("created_at", { ascending: false }).limit(10),
    stripeSkonfigurowany(),
    zaleglosc(supabase, ja.id),
  ]);
  const pakiet = plan?.offer_items as { name: string; description: string | null; price: number } | null;
  const faktura = (plan?.invoice ?? {}) as Record<string, string>;

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h1 className="m-0 text-xl font-extrabold">Pakiet i płatności</h1>
        <Link href="/zawodnik/oferty" className="przycisk-jasny min-h-8">
          Oferty
        </Link>
      </div>
      {oplacono && <Komunikat rodzaj="ok">Dziękujemy! Płatność została przyjęta – status odświeży się w ciągu kilku sekund.</Komunikat>}
      {zal.blokada && (
        <Komunikat rodzaj="blad">Aplikacja jest zablokowana z powodu zaległości powyżej miesiąca. Po opłaceniu wszystko wróci do normy.</Komunikat>
      )}

      <section className="karta flex flex-col gap-1">
        <span className="etykieta">Twój pakiet</span>
        {pakiet ? (
          <>
            <span className="text-lg font-extrabold">{pakiet.name}</span>
            <span className="text-sm">
              {kwotaPL(plan?.monthly_price ?? pakiet.price)} / miesiąc
              {plan?.start_month ? ` · od ${nazwaMiesiaca(plan.start_month as string)}` : ""}
              {plan?.end_month ? ` do ${nazwaMiesiaca(plan.end_month as string)}` : ""}
            </span>
            {pakiet.description && <p className="m-0 text-[13px] whitespace-pre-line text-szary">{pakiet.description}</p>}
          </>
        ) : (
          <span className="text-sm text-szary">Trener nie przypisał jeszcze pakietu.</span>
        )}
        {plan?.auto_pay && plan.stripe_pm_label && (
          <span className="mt-1 flex flex-wrap items-center gap-2 text-[13px]">
            <span className="znaczek bg-[#E4F4EA] text-ok">płatności automatyczne: {plan.stripe_pm_label as string}</span>
            <WylaczAutomat />
          </span>
        )}
      </section>

      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Do zapłaty</h2>
        <Naleznosci
          lista={(otwarte ?? []).map((n) => ({ id: n.id as string, title: n.title as string, amount: Number(n.amount), due_date: n.due_date as string, zalegla: (n.due_date as string) < dzis }))}
          online={online}
          automat={!!(plan?.auto_pay && plan.stripe_pm_id)}
        />
      </section>

      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Poproś o zmianę pakietu</h2>
        <FormularzAkcji akcja={zlozProsbe} przycisk="Poproś o zmianę" className="flex flex-col gap-2">
          <select name="item_id" className="pole" required defaultValue="">
            <option value="" disabled>
              Wybierz pakiet…
            </option>
            {(pakiety ?? [])
              .filter((p) => p.id !== plan?.package_id)
              .map((p) => (
                <option key={p.id as string} value={p.id as string}>
                  {p.name as string} – {kwotaPL(p.price as number)} / mies.
                </option>
              ))}
          </select>
          <textarea name="note" className="pole min-h-14" placeholder="Wiadomość do trenera (opcjonalnie)" maxLength={1000} />
        </FormularzAkcji>
        {(prosby ?? []).length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
            {(prosby ?? []).map((o) => (
              <li key={o.id as string} className="flex flex-wrap items-center gap-2">
                <span>{o.kind === "zamowienie" ? "Zamówienie" : "Zmiana pakietu"}:</span>
                <b>{o.item_name as string}</b>
                <span
                  className={`znaczek ${o.status === "zaakceptowane" ? "bg-[#E4F4EA] text-ok" : o.status === "odrzucone" ? "bg-ostrzezenie-tlo text-ostrzezenie" : "bg-blekit text-glowny"}`}
                >
                  {o.status === "nowe" ? "czeka na trenera" : (o.status as string)}
                </span>
                {o.coach_note && <span className="text-szary">„{o.coach_note as string}”</span>}
                {o.status === "nowe" && <AnulujProsbe id={o.id as string} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Historia płatności</h2>
        {(historia ?? []).length === 0 ? (
          <p className="m-0 text-sm text-szary">Brak płatności.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
            {(historia ?? []).map((h) => (
              <li key={h.id as string} className="flex flex-wrap items-baseline gap-x-2 border-b border-linia py-1">
                <span className="flex-1">{h.title as string}</span>
                <b className="font-mono">{kwotaPL(h.amount as number)}</b>
                <span className="text-[12px] text-szary">
                  {h.paid_at ? new Date(h.paid_at as string).toLocaleDateString("pl-PL") : ""} · {METODA[h.paid_method as string] ?? ""}
                </span>
                {h.invoice_url && (
                  <a href={h.invoice_url as string} target="_blank" rel="noreferrer" className="text-[12px] font-bold">
                    faktura
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Dane do faktury</h2>
        <p className="m-0 text-[13px] text-szary">Uzupełnij, jeśli potrzebujesz faktury na firmę. Bez NIP faktura będzie wystawiona na Ciebie.</p>
        <FormularzAkcji akcja={zapiszDaneFaktury} przycisk="Zapisz" className="grid grid-cols-2 gap-2">
          <input name="firma" className="pole col-span-2" placeholder="Nazwa firmy" defaultValue={faktura.firma ?? ""} />
          <input name="nip" className="pole" placeholder="NIP" defaultValue={faktura.nip ?? ""} />
          <input name="kod" className="pole" placeholder="Kod pocztowy" defaultValue={faktura.kod ?? ""} />
          <input name="ulica" className="pole" placeholder="Ulica i numer" defaultValue={faktura.ulica ?? ""} />
          <input name="miasto" className="pole" placeholder="Miasto" defaultValue={faktura.miasto ?? ""} />
        </FormularzAkcji>
      </section>
    </>
  );
}
