"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { adresAplikacji } from "@/lib/site";
import { BladStripe, stripe } from "@/lib/stripe";
import { kwotaPL, naliczAbonamenty, oznaczOplacone, pierwszyDzien, wystawFakture } from "@/lib/platnosci";
import { powiadom } from "@/lib/push";
import type { DaneFirmy, UstawieniaPlatnosci } from "@/lib/types";

export type Stan = { ok?: string; blad?: string };

const kwota = (v: unknown) => Math.round(Number(String(v ?? "").replace(",", ".").replace(/\s/g, "")) * 100) / 100;
const DZIEN = /^\d{4}-\d{2}-\d{2}$/;
const MIESIAC = /^\d{4}-\d{2}$/;

function odswiez() {
  revalidatePath("/trener/platnosci");
  revalidatePath("/zawodnik/pakiet");
  revalidatePath("/zawodnik/oferty");
}

/* ------------------------------- Oferta ------------------------------- */

export async function zapiszPozycje(_: Stan, fd: FormData): Promise<Stan> {
  await requireRole("head_coach");
  const id = String(fd.get("id") ?? "");
  const wiersz = {
    kind: String(fd.get("kind")),
    name: String(fd.get("name") ?? "").trim().slice(0, 120),
    description: String(fd.get("description") ?? "").trim().slice(0, 2000) || null,
    price: kwota(fd.get("price")),
    active: fd.get("active") === "on",
    sort: Number(fd.get("sort") ?? 0) || 0,
    updated_at: new Date().toISOString(),
  };
  if (!["pakiet", "dodatek", "usluga"].includes(wiersz.kind) || !wiersz.name || !(wiersz.price >= 0)) return { blad: "Uzupełnij nazwę, rodzaj i cenę." };
  const supabase = await createClient();
  const { error } = id ? await supabase.from("offer_items").update(wiersz).eq("id", id) : await supabase.from("offer_items").insert(wiersz);
  odswiez();
  return error ? { blad: "Nie udało się zapisać." } : { ok: id ? "Zapisano." : "Dodano do oferty." };
}

/* --------------------------- Plan rozliczeń --------------------------- */

export async function zapiszPlan(_: Stan, fd: FormData): Promise<Stan> {
  await requireRole("head_coach");
  const athleteId = String(fd.get("athlete_id"));
  const od = String(fd.get("start_month") ?? "");
  const doM = String(fd.get("end_month") ?? "");
  const cena = String(fd.get("monthly_price") ?? "").trim();
  const wiersz = {
    athlete_id: athleteId,
    package_id: String(fd.get("package_id") ?? "") || null,
    monthly_price: cena ? kwota(cena) : null,
    start_month: MIESIAC.test(od) ? `${od}-01` : null,
    end_month: MIESIAC.test(doM) ? `${doM}-01` : null,
    updated_at: new Date().toISOString(),
  };
  if (wiersz.end_month && wiersz.start_month && wiersz.end_month < wiersz.start_month) return { blad: "Miesiąc końcowy jest przed początkowym." };
  const supabase = await createClient();
  const { error } = await supabase.from("athlete_billing").upsert(wiersz, { onConflict: "athlete_id" });
  if (error) return { blad: "Nie udało się zapisać planu." };
  const ile = wiersz.package_id && wiersz.start_month ? await naliczAbonamenty(createAdminClient(), athleteId) : 0;
  odswiez();
  return { ok: ile ? `Zapisano. Naliczono opłaty: ${ile}.` : "Zapisano." };
}

/* ------------------------------ Należności ------------------------------ */

export async function dodajNaleznosc(_: Stan, fd: FormData): Promise<Stan> {
  const ja = await requireRole("head_coach");
  const athleteId = String(fd.get("athlete_id") ?? "");
  const title = String(fd.get("title") ?? "").trim().slice(0, 160);
  const amount = kwota(fd.get("amount"));
  const due = String(fd.get("due_date") ?? "");
  const okres = String(fd.get("period_month") ?? "");
  if (!athleteId || !title || !(amount > 0) || !DZIEN.test(due)) return { blad: "Uzupełnij zawodnika, tytuł, kwotę i termin." };
  const supabase = await createClient();
  const { error } = await supabase.from("charges").insert({
    athlete_id: athleteId,
    kind: MIESIAC.test(okres) ? "abonament" : "inna",
    period_month: MIESIAC.test(okres) ? `${okres}-01` : null,
    title,
    amount,
    due_date: due,
    created_by: ja.id,
  });
  if (error) return { blad: error.code === "23505" ? "Opłata za ten miesiąc już istnieje." : "Nie udało się dodać należności." };
  after(() => powiadom([athleteId], "komunikaty", { title: "Nowa płatność", body: `${title} – ${kwotaPL(amount)}`, url: "/zawodnik/pakiet", tag: "platnosc" }));
  odswiez();
  return { ok: "Dodano należność." };
}

/** Wpłata ręczna (przelew / gotówka) – zdejmuje zaległość. */
export async function wplataReczna(_: Stan, fd: FormData): Promise<Stan> {
  await requireRole("head_coach");
  const ids = fd.getAll("charge_id").map(String).filter(Boolean);
  const metoda = String(fd.get("metoda") ?? "przelew") as "przelew" | "gotowka" | "inna";
  if (!ids.length) return { blad: "Wybierz należność." };
  // sprawdzenie uprawnień przez RLS, zapis jak dla Stripe
  const supabase = await createClient();
  const { data } = await supabase.from("charges").select("id").in("id", ids);
  const ile = await oznaczOplacone(createAdminClient(), (data ?? []).map((x) => x.id as string), {
    metoda: ["przelew", "gotowka", "inna"].includes(metoda) ? metoda : "inna",
    notatka: String(fd.get("notatka") ?? "").trim().slice(0, 300) || null,
  });
  odswiez();
  return ile ? { ok: `Zapisano wpłatę (${ile}).` } : { blad: "Ta należność jest już rozliczona." };
}

export async function anulujNaleznosc(id: string): Promise<Stan> {
  await requireRole("head_coach");
  const supabase = await createClient();
  const { error } = await supabase.from("charges").update({ status: "anulowana" }).eq("id", id).eq("status", "oczekuje");
  odswiez();
  return error ? { blad: "Nie udało się anulować." } : { ok: "Anulowano." };
}

export async function cofnijWplate(id: string): Promise<Stan> {
  await requireRole("head_coach");
  const supabase = await createClient();
  const { data: c } = await supabase.from("charges").select("paid_method").eq("id", id).maybeSingle();
  if (c?.paid_method === "stripe") return { blad: "Płatność online cofasz zwrotem w panelu Stripe." };
  const { error } = await supabase
    .from("charges")
    .update({ status: "oczekuje", paid_at: null, paid_method: null, paid_note: null })
    .eq("id", id)
    .eq("status", "oplacona");
  odswiez();
  return error ? { blad: "Nie udało się cofnąć." } : { ok: "Cofnięto wpłatę." };
}

export async function faktura(id: string): Promise<Stan> {
  await requireRole("head_coach");
  const w = await wystawFakture(id);
  odswiez();
  return w.blad ? { blad: w.blad } : { ok: `Wystawiono dokument ${w.numer} w Fakturowo – wyślij go do KSeF w Fakturowo.` };
}

/* ------------------------- Prośby i zamówienia ------------------------- */

export async function decyzja(_: Stan, fd: FormData): Promise<Stan> {
  const ja = await requireRole("head_coach");
  const id = String(fd.get("id"));
  const akceptuj = fd.get("decyzja") === "tak";
  const uwagi = String(fd.get("coach_note") ?? "").trim().slice(0, 1000) || null;
  const supabase = await createClient();
  const { data: o } = await supabase.from("orders").select("*").eq("id", id).eq("status", "nowe").maybeSingle();
  if (!o) return { blad: "Ta prośba została już rozpatrzona." };

  if (akceptuj) {
    if (o.kind === "zamowienie") {
      const cena = kwota(fd.get("price") ?? o.price);
      if (cena > 0) {
        const termin = String(fd.get("due_date") ?? "");
        const { error } = await supabase.from("charges").insert({
          athlete_id: o.athlete_id,
          kind: "zamowienie",
          title: o.item_name,
          amount: cena,
          due_date: DZIEN.test(termin) ? termin : new Date().toISOString().slice(0, 10),
          order_id: o.id,
          created_by: ja.id,
        });
        if (error) return { blad: "Nie udało się utworzyć płatności." };
      }
    } else if (o.item_id) {
      // zmiana pakietu od wskazanego miesiąca (domyślnie następny)
      const od = String(fd.get("od_miesiaca") ?? "");
      const { data: plan } = await supabase.from("athlete_billing").select("start_month").eq("athlete_id", o.athlete_id).maybeSingle();
      const dzis = new Date().toISOString().slice(0, 10);
      const nastepny = pierwszyDzien(new Date(Date.UTC(Number(dzis.slice(0, 4)), Number(dzis.slice(5, 7)), 1)).toISOString().slice(0, 10));
      await supabase.from("athlete_billing").upsert(
        {
          athlete_id: o.athlete_id,
          package_id: o.item_id,
          monthly_price: null,
          start_month: plan?.start_month ?? (MIESIAC.test(od) ? `${od}-01` : nastepny),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "athlete_id" }
      );
    }
  }
  await supabase
    .from("orders")
    .update({ status: akceptuj ? "zaakceptowane" : "odrzucone", coach_note: uwagi, decided_by: ja.id, decided_at: new Date().toISOString() })
    .eq("id", id);
  after(() =>
    powiadom([o.athlete_id], "komunikaty", {
      title: akceptuj ? "Zatwierdzono" : "Odrzucono",
      body: `${o.kind === "zamowienie" ? "Zamówienie" : "Zmiana pakietu"}: ${o.item_name}${uwagi ? ` – ${uwagi}` : ""}`,
      url: "/zawodnik/pakiet",
    })
  );
  odswiez();
  return { ok: akceptuj ? "Zatwierdzono." : "Odrzucono." };
}

/* ------------------------------ Ustawienia ------------------------------ */

async function zapiszUstawieniaPlatnosci(zmiana: Partial<UstawieniaPlatnosci>) {
  const admin = createAdminClient();
  const { data } = await admin.from("app_settings").select("company").eq("id", 1).single();
  const firma = (data?.company ?? {}) as DaneFirmy;
  firma.platnosci = { ...(firma.platnosci ?? {}), ...zmiana };
  await admin.from("app_settings").update({ company: firma }).eq("id", 1);
}

/**
 * Klucz Stripe: zapis w Vault, test połączenia i rejestracja webhooka (sekret webhooka też trafia do Vault).
 * Klucz nie jest nigdzie wyświetlany ani logowany.
 */
export async function polaczStripe(_: Stan, fd: FormData): Promise<Stan> {
  await requireRole("head_coach");
  const klucz = String(fd.get("klucz") ?? "").trim();
  if (!/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/.test(klucz)) return { blad: "To nie wygląda na tajny klucz Stripe (zaczyna się od sk_test_ / sk_live_ lub rk_…)." };
  try {
    const konto = await stripe<{ id: string; settings?: { dashboard?: { display_name?: string } } }>("GET", "/account", {}, { klucz });
    const adres = await adresAplikacji();
    const url = `${adres}/api/stripe/webhook`;
    // usuń poprzedni webhook tej aplikacji (sekret pokazuje się tylko przy tworzeniu)
    const lista = await stripe<{ data: { id: string; url: string }[] }>("GET", "/webhook_endpoints", { limit: 100 }, { klucz });
    for (const w of lista.data.filter((w) => w.url === url)) await stripe("DELETE", `/webhook_endpoints/${w.id}`, {}, { klucz });
    const wh = await stripe<{ id: string; secret: string }>(
      "POST",
      "/webhook_endpoints",
      {
        url,
        description: "Power of Science – aplikacja (należności)",
        enabled_events: ["checkout.session.completed", "checkout.session.async_payment_succeeded", "payment_intent.succeeded"],
      },
      { klucz }
    );
    const admin = createAdminClient();
    await admin.rpc("ustaw_sekret_aplikacji", { p_nazwa: "stripe_secret_key", p_wartosc: klucz });
    await admin.rpc("ustaw_sekret_aplikacji", { p_nazwa: "stripe_webhook_secret", p_wartosc: wh.secret });
    await zapiszUstawieniaPlatnosci({ stripe_webhook_url: url });
    odswiez();
    const tryb = klucz.includes("_test_") ? "testowy" : "produkcyjny";
    return { ok: `Połączono ze Stripe (${konto.settings?.dashboard?.display_name ?? konto.id}, tryb ${tryb}). Webhook: ${url}` };
  } catch (e) {
    return { blad: e instanceof BladStripe ? `Stripe: ${e.message}` : "Nie udało się połączyć ze Stripe." };
  }
}

export async function rozlaczStripe(): Promise<Stan> {
  await requireRole("head_coach");
  const admin = createAdminClient();
  await admin.rpc("ustaw_sekret_aplikacji", { p_nazwa: "stripe_secret_key", p_wartosc: "" });
  await admin.rpc("ustaw_sekret_aplikacji", { p_nazwa: "stripe_webhook_secret", p_wartosc: "" });
  odswiez();
  return { ok: "Odłączono Stripe." };
}

export async function zapiszFakturowo(_: Stan, fd: FormData): Promise<Stan> {
  await requireRole("head_coach");
  const apiId = String(fd.get("api_id") ?? "").trim();
  const url = String(fd.get("url") ?? "").trim();
  if (url && !/^https:\/\/([a-z0-9-]+\.)*fakturowo\.pl\//i.test(url)) return { blad: "Adres API musi być adresem fakturowo.pl (https)." };
  if (apiId) await createAdminClient().rpc("ustaw_sekret_aplikacji", { p_nazwa: "fakturowo_api_id", p_wartosc: apiId });
  await zapiszUstawieniaPlatnosci({
    fakturowo_url: url || undefined,
    fakturowo_vat: String(fd.get("vat") ?? "23").slice(0, 6),
    fakturowo_rodzaj: Number(fd.get("rodzaj") ?? 0) || 0,
    dni_na_zaplate: Math.max(0, Math.min(28, Number(fd.get("dni") ?? 0) || 0)),
  });
  odswiez();
  return { ok: apiId ? "Zapisano (klucz Fakturowo w sejfie)." : "Zapisano ustawienia." };
}
