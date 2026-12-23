import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { BladStripe, groszy, sekret, stripe } from "@/lib/stripe";
import { powiadom } from "@/lib/push";
import { dzisiaj } from "@/lib/daty";
import { imieNazwisko } from "@/lib/format";
import type { UstawieniaPlatnosci } from "@/lib/types";

// Należności: naliczanie abonamentu, zaległości, Stripe Checkout, płatności automatyczne, faktury Fakturowo.

const MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];

export function nazwaMiesiaca(dzien: string): string {
  const [r, m] = dzien.split("-").map(Number);
  return `${MIESIACE[m - 1]} ${r}`;
}

export function pierwszyDzien(dzien: string): string {
  return `${dzien.slice(0, 7)}-01`;
}

function nastepnyMiesiac(dzien: string): string {
  const [r, m] = dzien.split("-").map(Number);
  return m === 12 ? `${r + 1}-01-01` : `${r}-${String(m + 1).padStart(2, "0")}-01`;
}

function dodajDniData(dzien: string, n: number): string {
  const d = new Date(`${dzien}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function kwotaPL(x: number | string | null | undefined): string {
  return `${Number(x ?? 0).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;
}

async function ustawienia(admin: SupabaseClient): Promise<UstawieniaPlatnosci> {
  const { data } = await admin.from("app_settings").select("company").eq("id", 1).maybeSingle();
  return ((data?.company as { platnosci?: UstawieniaPlatnosci } | null)?.platnosci ?? {}) as UstawieniaPlatnosci;
}

/**
 * Nalicza opłaty za pakiety: 1. dnia każdego miesiąca od miesiąca rozpoczęcia (do końcowego, jeśli wpisany),
 * nie dalej niż bieżący miesiąc. Zawodnik może mieć kilka pakietów. Miesiąc już naliczony (także anulowany) nie wraca.
 */
export async function naliczAbonamenty(admin: SupabaseClient = createAdminClient(), athleteId?: string): Promise<number> {
  let q = admin
    .from("athlete_subscriptions")
    .select("id, athlete_id, monthly_price, start_month, end_month, offer_items(name, price), profiles!athlete_subscriptions_athlete_id_fkey(is_active)");
  if (athleteId) q = q.eq("athlete_id", athleteId);
  const { data: subs } = await q;
  if (!subs?.length) return 0;
  const ust = await ustawienia(admin);
  const biezacy = pierwszyDzien(dzisiaj());
  let ile = 0;
  const noweIds: string[] = [];

  for (const p of subs) {
    const prof = (Array.isArray(p.profiles) ? p.profiles[0] : p.profiles) as { is_active?: boolean } | null;
    if (prof && prof.is_active === false) continue;
    const pakiet = (Array.isArray(p.offer_items) ? p.offer_items[0] : p.offer_items) as { name: string; price: number } | null;
    const kwota = Number(p.monthly_price ?? pakiet?.price ?? 0);
    if (!pakiet || !(kwota > 0)) continue;
    const koniec = p.end_month && (p.end_month as string) < biezacy ? (p.end_month as string) : biezacy;
    const { data: istniejace } = await admin.from("charges").select("period_month").eq("subscription_id", p.id).eq("kind", "abonament");
    const sa = new Set((istniejace ?? []).map((x) => x.period_month as string));
    const nowe = [];
    for (let m = p.start_month as string; m <= koniec && nowe.length < 36; m = nastepnyMiesiac(m)) {
      if (sa.has(m)) continue;
      nowe.push({
        athlete_id: p.athlete_id,
        subscription_id: p.id,
        kind: "abonament",
        period_month: m,
        title: `${pakiet.name} – ${nazwaMiesiaca(m)}`,
        amount: kwota,
        due_date: dodajDniData(m, Math.max(0, Math.min(28, ust.dni_na_zaplate ?? 0))),
      });
    }
    if (!nowe.length) continue;
    const { data } = await admin.from("charges").insert(nowe).select("id");
    if (!data?.length) continue;
    ile += data.length;
    noweIds.push(...data.map((x) => x.id as string));
  }
  await powiadomOOplatach(admin, noweIds);
  return ile;
}

export interface Zaleglosc {
  od: string | null;
  kwota: number;
  liczba: number;
  dniZaleglosci: number;
  blokada: boolean;
}

/** Zaległość zawodnika; blokada aplikacji po miesiącu od najstarszego terminu. */
export async function zaleglosc(supabase: SupabaseClient, athleteId: string): Promise<Zaleglosc> {
  const { data } = await supabase.rpc("zaleglosc", { p_athlete: athleteId });
  const w = (Array.isArray(data) ? data[0] : data) as { od: string | null; kwota: number; liczba: number } | null;
  const od = w?.od ?? null;
  const dzis = dzisiaj();
  const dni = od ? Math.round((Date.parse(`${dzis}T12:00:00Z`) - Date.parse(`${od}T12:00:00Z`)) / 86400000) : 0;
  // „po 1 miesiącu zaległości” – ten sam dzień kolejnego miesiąca
  const [r, m, d] = (od ?? "2000-01-01").split("-").map(Number);
  const miesiacPozniej = new Date(Date.UTC(m === 12 ? r + 1 : r, m === 12 ? 0 : m, Math.min(d, 28))).toISOString().slice(0, 10);
  return { od, kwota: Number(w?.kwota ?? 0), liczba: Number(w?.liczba ?? 0), dniZaleglosci: dni, blokada: !!od && dzis >= miesiacPozniej };
}

/**
 * Zapisuje płatność online na saldzie zawodnika i rozlicza nią wskazane należności (nadwyżka zostaje jako nadpłata).
 * Zwraca false, gdy ta płatność jest już zapisana – Stripe potrafi przysłać to samo zdarzenie kilka razy.
 */
export async function zapiszWplateOnline(admin: SupabaseClient, athleteId: string, kwota: number, ids: string[], d: { platnosc: string; sesja?: string | null }): Promise<boolean> {
  const { data, error } = await admin.rpc("zapisz_wplate", {
    p_athlete: athleteId,
    p_amount: kwota,
    p_method: "stripe",
    p_najpierw: ids,
    p_intent: d.platnosc,
    p_sesja: d.sesja ?? null,
  });
  if (error) throw new Error(`Nie zapisano płatności online: ${error.message}`);
  return !!data;
}

/** Powiadomienie o nowych opłatach; gdy pokryła je nadpłata, zawodnik widzi to od razu. */
export async function powiadomOOplatach(admin: SupabaseClient, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const { data } = await admin.from("charges").select("athlete_id, title, amount, covered").in("id", ids).neq("status", "anulowana");
  for (const id of new Set((data ?? []).map((x) => x.athlete_id as string))) {
    const jego = (data ?? []).filter((x) => x.athlete_id === id);
    const suma = jego.reduce((a, x) => a + Number(x.amount), 0);
    const zostalo = jego.reduce((a, x) => a + Number(x.amount) - Number(x.covered), 0);
    await powiadom([id], "komunikaty", {
      title: zostalo > 0 ? "Nowa płatność" : "Opłacone z nadpłaty",
      body: `${jego.map((x) => x.title).join(", ")} – ${kwotaPL(suma)}${zostalo > 0 && zostalo < suma ? `, po odjęciu nadpłaty: ${kwotaPL(zostalo)}` : ""}`,
      url: "/zawodnik/pakiet",
      tag: "platnosc",
    });
  }
}

/** Klient Stripe zawodnika (tworzony przy pierwszej płatności). */
async function klientStripe(admin: SupabaseClient, athleteId: string): Promise<string> {
  const [{ data: b }, { data: p }] = await Promise.all([
    admin.from("athlete_billing").select("stripe_customer_id").eq("athlete_id", athleteId).maybeSingle(),
    admin.from("profiles").select("email, first_name, last_name").eq("id", athleteId).single(),
  ]);
  if (b?.stripe_customer_id) return b.stripe_customer_id as string;
  const k = await stripe<{ id: string }>(
    "POST",
    "/customers",
    { email: p?.email, name: p ? imieNazwisko(p as never) : undefined, metadata: { athlete_id: athleteId }, preferred_locales: ["pl"] },
    { idempotencja: `klient-${athleteId}` }
  );
  await admin.from("athlete_billing").upsert({ athlete_id: athleteId, stripe_customer_id: k.id }, { onConflict: "athlete_id" });
  return k.id;
}

/** Sesja Stripe Checkout dla wybranych należności zawodnika (karta, Apple/Google Pay, BLIK, P24 – wg ustawień konta Stripe). */
export async function sesjaPlatnosci(athleteId: string, ids: string[], adres: string, zapamietaj: boolean): Promise<string> {
  const admin = createAdminClient();
  const { data: nal } = await admin.from("charges").select("id, title, amount, covered").eq("athlete_id", athleteId).eq("status", "oczekuje").in("id", ids);
  if (!nal?.length) throw new BladStripe("Brak należności do zapłaty.", 400);
  const customer = await klientStripe(admin, athleteId);
  const sesja = await stripe<{ id: string; url: string }>("POST", "/checkout/sessions", {
    mode: "payment",
    customer,
    locale: "pl",
    currency: "pln",
    line_items: nal.map((n) => ({
      quantity: 1,
      price_data: { currency: "pln", unit_amount: groszy(Number(n.amount) - Number(n.covered)), product_data: { name: n.title as string } },
    })),
    metadata: { athlete_id: athleteId, charge_ids: nal.map((n) => n.id).join(","), zapamietaj: zapamietaj ? "1" : "0" },
    payment_intent_data: {
      metadata: { athlete_id: athleteId, charge_ids: nal.map((n) => n.id).join(",") },
      description: nal.map((n) => n.title).join(", ").slice(0, 300),
      ...(zapamietaj ? { setup_future_usage: "off_session" } : {}),
    },
    success_url: `${adres}/zawodnik/pakiet?oplacono=1`,
    cancel_url: `${adres}/zawodnik/pakiet`,
  });
  await admin.from("charges").update({ stripe_session_id: sesja.id }).in("id", nal.map((n) => n.id as string));
  return sesja.url;
}

/** Zapis metody płatności po płatności z „zapamiętaj” (płatności automatyczne). */
export async function zapiszMetode(admin: SupabaseClient, athleteId: string, paymentIntentId: string): Promise<void> {
  const pi = await stripe<{ payment_method?: { id: string; type: string; card?: { brand: string; last4: string } } }>(
    "GET",
    `/payment_intents/${paymentIntentId}`,
    { expand: ["payment_method"] }
  );
  const pm = pi.payment_method;
  if (!pm?.id) return;
  const etykieta = pm.card ? `${pm.card.brand.toUpperCase()} •••• ${pm.card.last4}` : pm.type.toUpperCase();
  await admin.from("athlete_billing").upsert(
    { athlete_id: athleteId, stripe_pm_id: pm.id, stripe_pm_label: etykieta, auto_pay: true, updated_at: new Date().toISOString() },
    { onConflict: "athlete_id" }
  );
}

/** Płatności automatyczne: pobiera należności w dniu terminu z zapisanej metody (jedna próba na należność). */
export async function platnosciAutomatyczne(admin: SupabaseClient = createAdminClient()): Promise<number> {
  if (!(await sekret("stripe_secret_key"))) return 0;
  const { data: plany } = await admin
    .from("athlete_billing")
    .select("athlete_id, stripe_customer_id, stripe_pm_id")
    .eq("auto_pay", true)
    .not("stripe_pm_id", "is", null)
    .not("stripe_customer_id", "is", null);
  let ile = 0;
  for (const p of plany ?? []) {
    const { data: nal } = await admin
      .from("charges")
      .select("id, title, amount, covered")
      .eq("athlete_id", p.athlete_id)
      .eq("status", "oczekuje")
      .is("auto_attempted_at", null)
      .lte("due_date", dzisiaj());
    for (const n of nal ?? []) {
      const kwota = Number(n.amount) - Number(n.covered); // bez części zapłaconej wcześniej
      await admin.from("charges").update({ auto_attempted_at: new Date().toISOString() }).eq("id", n.id);
      try {
        const pi = await stripe<{ id: string; status: string }>(
          "POST",
          "/payment_intents",
          {
            amount: groszy(kwota),
            currency: "pln",
            customer: p.stripe_customer_id,
            payment_method: p.stripe_pm_id,
            off_session: true,
            confirm: true,
            description: n.title,
            metadata: { athlete_id: p.athlete_id, charge_ids: n.id, zrodlo: "auto" },
          },
          { idempotencja: `auto-${n.id}` }
        );
        if (pi.status === "succeeded" && (await zapiszWplateOnline(admin, p.athlete_id as string, kwota, [n.id as string], { platnosc: pi.id }))) ile++;
      } catch {
        await powiadom([p.athlete_id as string], "komunikaty", {
          title: "Płatność automatyczna nie powiodła się",
          body: `${n.title} – ${kwotaPL(kwota)}. Zapłać w aplikacji (Pakiet).`,
          url: "/zawodnik/pakiet",
          tag: "platnosc",
        });
      }
    }
  }
  return ile;
}

/** Faktura w Fakturowo.pl dla opłaconej należności (do KSeF wysyłasz w Fakturowo). */
export async function wystawFakture(chargeId: string): Promise<{ numer?: string; url?: string; blad?: string }> {
  const admin = createAdminClient();
  const apiId = await sekret("fakturowo_api_id");
  if (!apiId) return { blad: "Wpisz klucz API Fakturowo w Ustawieniach → Płatności." };
  const ust = await ustawienia(admin);
  const { data: c } = await admin.from("charges").select("*, profiles!charges_athlete_id_fkey(email, first_name, last_name)").eq("id", chargeId).single();
  if (!c) return { blad: "Nie znaleziono należności." };
  if (c.invoice_number) return { blad: "Faktura już wystawiona." };
  const { data: b } = await admin.from("athlete_billing").select("invoice").eq("athlete_id", c.athlete_id).maybeSingle();
  const f = (b?.invoice ?? {}) as Record<string, string>;
  const prof = c.profiles as { email: string; first_name: string | null; last_name: string | null };
  const firma = !!f.nip;
  const dataDMY = (iso: string) => iso.slice(0, 10).split("-").reverse().join("-");

  const p = new URLSearchParams({
    api_id: apiId,
    api_zadanie: "1",
    dokument_rodzaj: String(ust.fakturowo_rodzaj ?? 0),
    dokument_dostep: "1",
    dokument_status: c.status === "oplacona" ? "1" : "0",
    dokument_zaplata: c.paid_method === "gotowka" ? "13" : c.paid_method === "stripe" ? "21" : "0",
    dokument_data_s: dataDMY(c.period_month ?? c.due_date),
    ...(c.paid_at ? { dokument_data_p: dataDMY(c.paid_at) } : {}),
    nabywca_email: prof.email,
    nabywca_kraj: "PL",
    produkt_nazwa: c.title,
    produkt_ilosc: "1",
    produkt_jm: "1",
    produkt_stawka_vat: ust.fakturowo_vat || "23",
    produkt_wartosc_brutto: Number(c.amount).toFixed(2),
    api_parametr: c.id,
  });
  if (firma) {
    p.set("nabywca_nazwa", f.firma || imieNazwisko(prof as never));
    p.set("nabywca_nip", f.nip.replace(/\D/g, ""));
  } else {
    p.set("nabywca_osoba", "1");
    p.set("nabywca_imie", prof.first_name ?? "");
    p.set("nabywca_nazwisko", prof.last_name ?? "");
  }
  if (f.ulica) p.set("nabywca_ulica", f.ulica);
  if (f.kod) p.set("nabywca_kod", f.kod);
  if (f.miasto) p.set("nabywca_miasto", f.miasto);

  const odp = await fetch(ust.fakturowo_url || "https://www.fakturowo.pl/api", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: p.toString(),
    cache: "no-store",
  });
  const linie = (await odp.text()).split(/\r?\n/);
  if (linie[0]?.trim() !== "1") return { blad: `Fakturowo: ${linie[1] ?? "błąd"}` };
  const numer = linie[1]?.trim();
  const url = linie[2]?.trim() || undefined;
  await admin.from("charges").update({ invoice_number: numer, invoice_url: url ?? null }).eq("id", chargeId);
  return { numer, url };
}
