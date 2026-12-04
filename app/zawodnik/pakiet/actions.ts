"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { adresAplikacji } from "@/lib/site";
import { BladStripe, stripe, stripeSkonfigurowany } from "@/lib/stripe";
import { kwotaPL, sesjaPlatnosci } from "@/lib/platnosci";
import { powiadom, trenerzyGlowni } from "@/lib/push";
import { imieNazwisko } from "@/lib/format";

type Stan = { ok?: string; blad?: string };

function odswiez() {
  revalidatePath("/zawodnik", "layout");
  revalidatePath("/trener/platnosci");
}

/** Płatność online (Stripe Checkout) – zwraca adres strony płatności. */
export async function zaplac(ids: string[], zapamietaj: boolean): Promise<{ url?: string; blad?: string }> {
  const ja = await requireRole("athlete");
  if (!(await stripeSkonfigurowany())) return { blad: "Płatności online nie są jeszcze włączone – skontaktuj się z trenerem." };
  try {
    return { url: await sesjaPlatnosci(ja.id, ids.slice(0, 24), await adresAplikacji(), zapamietaj) };
  } catch (e) {
    return { blad: e instanceof BladStripe ? e.message : "Nie udało się rozpocząć płatności." };
  }
}

export async function wylaczAutomat(): Promise<Stan> {
  const ja = await requireRole("athlete");
  const admin = createAdminClient();
  const { data: b } = await admin.from("athlete_billing").select("stripe_pm_id").eq("athlete_id", ja.id).maybeSingle();
  if (b?.stripe_pm_id) {
    try {
      await stripe("POST", `/payment_methods/${b.stripe_pm_id}/detach`);
    } catch {}
  }
  await admin.from("athlete_billing").update({ auto_pay: false, stripe_pm_id: null, stripe_pm_label: null }).eq("athlete_id", ja.id);
  odswiez();
  return { ok: "Wyłączono płatności automatyczne i usunięto zapisaną kartę." };
}

export async function zapiszDaneFaktury(_: Stan, fd: FormData): Promise<Stan> {
  const ja = await requireRole("athlete");
  const v = (k: string, n = 120) => String(fd.get(k) ?? "").trim().slice(0, n);
  const nip = v("nip", 20).replace(/[^\dA-Z]/gi, "");
  if (nip && nip.replace(/\D/g, "").length !== 10) return { blad: "NIP powinien mieć 10 cyfr." };
  const invoice = { firma: v("firma", 160), nip, ulica: v("ulica"), kod: v("kod", 10), miasto: v("miasto") };
  const supabase = await createClient();
  const { data: jest } = await supabase.from("athlete_billing").select("athlete_id").eq("athlete_id", ja.id).maybeSingle();
  const { error } = jest
    ? await supabase.from("athlete_billing").update({ invoice, updated_at: new Date().toISOString() }).eq("athlete_id", ja.id)
    : await supabase.from("athlete_billing").insert({ athlete_id: ja.id, invoice });
  odswiez();
  return error ? { blad: "Nie udało się zapisać." } : { ok: "Zapisano dane do faktury." };
}

/** „Poproś o zmianę” pakietu albo „Zamów” dodatek / usługę – trener dostaje powiadomienie i zatwierdza. */
export async function zlozProsbe(_: Stan, fd: FormData): Promise<Stan> {
  const ja = await requireRole("athlete");
  const itemId = String(fd.get("item_id") ?? "");
  const supabase = await createClient();
  const { data: poz } = await supabase.from("offer_items").select("id, kind, name, price").eq("id", itemId).eq("active", true).maybeSingle();
  if (!poz) return { blad: "Wybierz pozycję z oferty." };
  const kind = poz.kind === "pakiet" ? "zmiana_pakietu" : "zamowienie";
  const { data: otwarta } = await supabase.from("orders").select("id").eq("athlete_id", ja.id).eq("item_id", itemId).eq("status", "nowe").maybeSingle();
  if (otwarta) return { blad: "Ta prośba już czeka na decyzję trenera." };
  const { error } = await supabase.from("orders").insert({
    athlete_id: ja.id,
    kind,
    item_id: poz.id,
    item_name: poz.name,
    price: poz.price,
    note: String(fd.get("note") ?? "").trim().slice(0, 1000) || null,
  });
  if (error) return { blad: "Nie udało się wysłać." };
  after(async () =>
    powiadom(await trenerzyGlowni(), "alerty", {
      title: kind === "zamowienie" ? "Nowe zamówienie" : "Prośba o zmianę pakietu",
      body: `${imieNazwisko(ja)}: ${poz.name} (${kwotaPL(poz.price as number)})`,
      url: "/trener/platnosci?t=prosby",
    })
  );
  odswiez();
  return { ok: kind === "zamowienie" ? "Zamówienie wysłane do trenera." : "Prośba wysłana do trenera." };
}

export async function anulujProsbe(id: string): Promise<Stan> {
  const ja = await requireRole("athlete");
  const supabase = await createClient();
  await supabase.from("orders").update({ status: "anulowane" }).eq("id", id).eq("athlete_id", ja.id).eq("status", "nowe");
  odswiez();
  return { ok: "Anulowano." };
}
