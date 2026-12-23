"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { adresAplikacji } from "@/lib/site";
import { BladStripe, stripe } from "@/lib/stripe";
import { kwotaPL, naliczAbonamenty, pierwszyDzien, powiadomOOplatach, wystawFakture } from "@/lib/platnosci";
import { czytajKwote } from "@/lib/saldo";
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
    package_type_id: fd.get("kind") === "pakiet" ? String(fd.get("package_type_id") ?? "") || null : null,
    trening_1na1: fd.get("kind") !== "pakiet" && fd.get("trening_1na1") === "on",
    updated_at: new Date().toISOString(),
  };
  if (!["pakiet", "dodatek", "usluga"].includes(wiersz.kind) || !wiersz.name || !(wiersz.price >= 0)) return { blad: "Uzupełnij nazwę, rodzaj i cenę." };
  if (wiersz.trening_1na1 && !(wiersz.price > 0)) return { blad: "Trening 1/1 musi mieć cenę większą od zera." };
  const supabase = await createClient();
  const { error } = id ? await supabase.from("offer_items").update(wiersz).eq("id", id) : await supabase.from("offer_items").insert(wiersz);
  odswiez();
  return error ? { blad: "Nie udało się zapisać." } : { ok: id ? "Zapisano." : "Dodano do oferty." };
}

/** Nazwy rodzajów pakietów (tyle o pakiecie widzi trener motoryczny). Pusta nazwa usuwa rodzaj. */
export async function zapiszRodzajePakietow(_: Stan, fd: FormData): Promise<Stan> {
  await requireRole("head_coach");
  const supabase = await createClient();
  const { data: rodzaje } = await supabase.from("package_types").select("id, name");
  for (const r of rodzaje ?? []) {
    const nazwa = fd.get(`rodzaj.${r.id}`);
    if (nazwa === null) continue;
    const name = String(nazwa).trim().slice(0, 80);
    if (name === r.name) continue;
    const { error } = name ? await supabase.from("package_types").update({ name }).eq("id", r.id) : await supabase.from("package_types").delete().eq("id", r.id);
    if (error) return { blad: "Nie udało się zapisać." };
  }
  const nowy = String(fd.get("nowy") ?? "").trim().slice(0, 80);
  if (nowy) {
    const { error } = await supabase.from("package_types").insert({ name: nowy, sort: ((rodzaje ?? []).length + 1) * 10 });
    if (error) return { blad: "Nie udało się dodać rodzaju." };
  }
  odswiez();
  revalidatePath("/motoryczny/platnosci");
  return { ok: "Zapisano rodzaje pakietów." };
}

/* ------------------- Pakiety i usługi zawodnika ------------------- */

/** Pakiet miesięczny zawodnika (może mieć kilka). Opłaty naliczają się od razu za miesiące do bieżącego. */
export async function zapiszPakietZawodnika(_: Stan, fd: FormData): Promise<Stan> {
  await requireRole("head_coach");
  const id = String(fd.get("id") ?? "");
  const od = String(fd.get("start_month") ?? "");
  const doM = String(fd.get("end_month") ?? "");
  const cena = String(fd.get("monthly_price") ?? "").trim();
  const athleteId = String(fd.get("athlete_id") ?? "");
  const wiersz = {
    item_id: String(fd.get("item_id") ?? ""),
    monthly_price: cena ? kwota(cena) : null,
    start_month: MIESIAC.test(od) ? `${od}-01` : "",
    end_month: MIESIAC.test(doM) ? `${doM}-01` : null,
    note: String(fd.get("note") ?? "").trim().slice(0, 300) || null,
    updated_at: new Date().toISOString(),
  };
  if (!wiersz.item_id || !wiersz.start_month) return { blad: "Wybierz pakiet i miesiąc rozpoczęcia." };
  if (wiersz.end_month && wiersz.end_month < wiersz.start_month) return { blad: "Miesiąc końcowy jest przed początkowym." };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("athlete_subscriptions").update(wiersz).eq("id", id)
    : await supabase.from("athlete_subscriptions").insert({ ...wiersz, athlete_id: athleteId });
  if (error) return { blad: "Nie udało się zapisać pakietu." };
  const ile = await naliczAbonamenty(createAdminClient(), athleteId);
  odswiez();
  return { ok: ile ? `Zapisano. Naliczono opłaty: ${ile}.` : "Zapisano." };
}

export async function usunPakietZawodnika(id: string): Promise<Stan> {
  await requireRole("head_coach");
  const supabase = await createClient();
  const { error } = await supabase.from("athlete_subscriptions").delete().eq("id", id);
  odswiez();
  return error ? { blad: "Nie udało się usunąć." } : { ok: "Usunięto pakiet (naliczone opłaty zostały)." };
}

/** Usługa / dodatek dla zawodnika – jednorazowa należność z pozycji oferty. */
export async function dodajUsluge(_: Stan, fd: FormData): Promise<Stan> {
  const ja = await requireRole("head_coach");
  const athleteId = String(fd.get("athlete_id") ?? "");
  const supabase = await createClient();
  const { data: poz } = await supabase.from("offer_items").select("name, price").eq("id", String(fd.get("item_id") ?? "")).maybeSingle();
  if (!poz) return { blad: "Wybierz usługę z oferty." };
  const cena = String(fd.get("price") ?? "").trim() ? kwota(fd.get("price")) : Number(poz.price);
  const termin = String(fd.get("due_date") ?? "");
  if (!(cena > 0)) return { blad: "Podaj kwotę większą od zera." };
  const opis = String(fd.get("title") ?? "").trim();
  const { data: nowa, error } = await supabase
    .from("charges")
    .insert({
      athlete_id: athleteId,
      kind: "zamowienie",
      title: (opis || poz.name) as string,
      amount: cena,
      due_date: DZIEN.test(termin) ? termin : new Date().toISOString().slice(0, 10),
      created_by: ja.id,
    })
    .select("id")
    .single();
  if (error || !nowa) return { blad: "Nie udało się dodać usługi." };
  after(() => powiadomOOplatach(createAdminClient(), [nowa.id as string]));
  odswiez();
  return { ok: "Dodano usługę." };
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
  const { data: nowa, error } = await supabase
    .from("charges")
    .insert({
      athlete_id: athleteId,
      kind: MIESIAC.test(okres) ? "abonament" : "inna",
      period_month: MIESIAC.test(okres) ? `${okres}-01` : null,
      title,
      amount,
      due_date: due,
      created_by: ja.id,
    })
    .select("id")
    .single();
  if (error || !nowa) return { blad: error?.code === "23505" ? "Opłata za ten miesiąc już istnieje." : "Nie udało się dodać należności." };
  after(() => powiadomOOplatach(createAdminClient(), [nowa.id as string]));
  odswiez();
  return { ok: "Dodano należność." };
}

const METODY = ["gotowka", "blik", "przelew", "inna"];
/** Błędy zgłoszone przez funkcje w bazie są po polsku; pozostałych nie pokazujemy. */
const opisBledu = (e: { code?: string; message: string }, inny: string) => (e.code === "P0001" ? e.message : inny);

/** Wpłata ręczna na saldo zawodnika: rozlicza opłaty od najstarszej, nadwyżka zostaje na kolejne. */
export async function wplataReczna(d: { zawodnik: string; kwota: string; metoda: string; dzien: string; notatka: string }): Promise<Stan> {
  await requireRole("head_coach");
  const ile = czytajKwote(String(d.kwota ?? ""));
  if (!d.zawodnik) return { blad: "Wybierz zawodnika." };
  if (ile === null) return { blad: "Podaj kwotę, np. 600 albo 600,50." };
  if (!DZIEN.test(d.dzien)) return { blad: "Podaj dzień wpłaty." };
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("zapisz_wplate", {
    p_athlete: d.zawodnik,
    p_amount: ile,
    p_method: METODY.includes(d.metoda) ? d.metoda : "inna",
    p_day: d.dzien,
    p_note: d.notatka || null,
  });
  if (error || !id) return { blad: error ? opisBledu(error, "Nie udało się zapisać wpłaty.") : "Nie udało się zapisać wpłaty." };
  const [{ data: r }, { data: salda }] = await Promise.all([
    supabase.from("payment_allocations").select("amount, charges(title, amount, covered, due_date)").eq("payment_id", id as string),
    supabase.rpc("salda"),
  ]);
  const saldo = ((salda ?? []) as { athlete_id: string; nadplata: number; do_zaplaty: number }[]).find((x) => x.athlete_id === d.zawodnik);
  const opis = ((r ?? []) as unknown as { amount: number; charges: { title: string; amount: number; covered: number; due_date: string } }[])
    .sort((a, b) => (a.charges.due_date < b.charges.due_date ? -1 : 1))
    .map((x) => {
      const zostalo = Number(x.charges.amount) - Number(x.charges.covered);
      return `${x.charges.title}: ${kwotaPL(x.amount)}${zostalo > 0 ? ` (zostało ${kwotaPL(zostalo)})` : ""}`;
    });
  odswiez();
  const koniec = saldo ? (Number(saldo.nadplata) > 0 ? ` Nadpłata: ${kwotaPL(saldo.nadplata)}.` : Number(saldo.do_zaplaty) > 0 ? ` Zostało do zapłaty: ${kwotaPL(saldo.do_zaplaty)}.` : " Wszystko opłacone.") : "";
  return { ok: `Zapisano ${kwotaPL(ile)}.${opis.length ? ` Rozliczono: ${opis.join("; ")}.` : ""}${koniec}` };
}

/** Anuluje opłatę; jeśli była już (częściowo) zapłacona, kwota wraca na saldo zawodnika. */
export async function anulujNaleznosc(id: string): Promise<Stan> {
  await requireRole("head_coach");
  const supabase = await createClient();
  const { data, error } = await supabase.from("charges").update({ status: "anulowana" }).eq("id", id).neq("status", "anulowana").select("id");
  odswiez();
  return error || !data?.length ? { blad: "Nie udało się anulować." } : { ok: "Anulowano." };
}

/** Cofa pomyłkę: opłaty rozliczone tą wpłatą wracają do nieopłaconych. */
export async function cofnijWplate(id: string): Promise<Stan> {
  await requireRole("head_coach");
  const { data, error } = await (await createClient()).rpc("cofnij_wplate", { p_id: id });
  odswiez();
  if (error) return { blad: opisBledu(error, "Nie udało się cofnąć wpłaty.") };
  return data === true ? { ok: "Cofnięto wpłatę." } : { blad: "Ta wpłata jest już cofnięta." };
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
      // zmiana pakietu: nowy pakiet od następnego miesiąca; dotychczasowe kończą się w bieżącym
      const dzis = new Date().toISOString().slice(0, 10);
      const biezacy = pierwszyDzien(dzis);
      const nastepny = new Date(Date.UTC(Number(dzis.slice(0, 4)), Number(dzis.slice(5, 7)), 1)).toISOString().slice(0, 10);
      if (fd.get("zakoncz_stare") !== "nie") {
        await supabase
          .from("athlete_subscriptions")
          .update({ end_month: biezacy, updated_at: new Date().toISOString() })
          .eq("athlete_id", o.athlete_id)
          .or(`end_month.is.null,end_month.gt.${biezacy}`)
          .lte("start_month", biezacy);
      }
      await supabase.from("athlete_subscriptions").insert({ athlete_id: o.athlete_id, item_id: o.item_id, start_month: nastepny });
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
    dni_na_zaplate: Math.max(0, Math.min(28, Math.round(Number(fd.get("dni") ?? 0)) || 0)),
    dni_na_zaplate_1na1: Math.max(0, Math.min(60, Math.round(Number(fd.get("dni_1na1") ?? 7)) || 0)),
  });
  odswiez();
  return { ok: apiId ? "Zapisano (klucz Fakturowo w sejfie)." : "Zapisano ustawienia." };
}
