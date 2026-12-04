import "server-only";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

// Stripe przez REST (bez SDK). Klucze w Supabase Vault – wpisuje je trener w Ustawieniach → Płatności.

export class BladStripe extends Error {
  constructor(
    message: string,
    public status: number,
    public kod?: string
  ) {
    super(message);
  }
}

export async function sekret(nazwa: "stripe_secret_key" | "stripe_webhook_secret" | "fakturowo_api_id"): Promise<string | null> {
  const { data } = await createAdminClient().rpc("sekret_aplikacji", { p_nazwa: nazwa });
  return (data as string | null) || null;
}

export async function stripeSkonfigurowany(): Promise<boolean> {
  return !!(await sekret("stripe_secret_key"));
}

/** Kodowanie parametrów jak w SDK: a[b][0]=c */
function koduj(obiekt: Record<string, unknown>, prefiks = ""): string[] {
  const wynik: string[] = [];
  for (const [k, v] of Object.entries(obiekt)) {
    if (v === undefined || v === null) continue;
    const klucz = prefiks ? `${prefiks}[${k}]` : k;
    if (Array.isArray(v)) {
      v.forEach((el, i) => {
        if (el !== null && typeof el === "object") wynik.push(...koduj(el as Record<string, unknown>, `${klucz}[${i}]`));
        else wynik.push(`${encodeURIComponent(`${klucz}[${i}]`)}=${encodeURIComponent(String(el))}`);
      });
    } else if (typeof v === "object") {
      wynik.push(...koduj(v as Record<string, unknown>, klucz));
    } else {
      wynik.push(`${encodeURIComponent(klucz)}=${encodeURIComponent(String(v))}`);
    }
  }
  return wynik;
}

export async function stripe<T = Record<string, unknown>>(
  metoda: "GET" | "POST" | "DELETE",
  sciezka: string,
  parametry: Record<string, unknown> = {},
  opcje: { klucz?: string; idempotencja?: string } = {}
): Promise<T> {
  const klucz = opcje.klucz ?? (await sekret("stripe_secret_key"));
  if (!klucz) throw new BladStripe("Stripe nie jest skonfigurowany (Ustawienia → Płatności).", 0);
  const zapytanie = koduj(parametry).join("&");
  const url = `https://api.stripe.com/v1${sciezka}${metoda === "GET" && zapytanie ? `?${zapytanie}` : ""}`;
  const odp = await fetch(url, {
    method: metoda,
    headers: {
      Authorization: `Bearer ${klucz}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(opcje.idempotencja ? { "Idempotency-Key": opcje.idempotencja } : {}),
    },
    body: metoda === "GET" ? undefined : zapytanie,
    cache: "no-store",
  });
  const json = (await odp.json().catch(() => ({}))) as { error?: { message?: string; code?: string; decline_code?: string } } & T;
  if (!odp.ok) throw new BladStripe(json.error?.message ?? `Stripe: błąd ${odp.status}`, odp.status, json.error?.decline_code ?? json.error?.code);
  return json;
}

/** Weryfikacja podpisu webhooka (nagłówek Stripe-Signature: t=…,v1=…). */
export function podpisPoprawny(cialo: string, naglowek: string, sekretWebhooka: string, tolerancja = 300): boolean {
  const czesci = Object.fromEntries(
    naglowek.split(",").map((x) => {
      const i = x.indexOf("=");
      return [x.slice(0, i), x.slice(i + 1)];
    })
  );
  const t = Number(czesci.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > tolerancja) return false;
  const oczekiwany = crypto.createHmac("sha256", sekretWebhooka).update(`${t}.${cialo}`).digest("hex");
  const podpisy = naglowek
    .split(",")
    .filter((x) => x.startsWith("v1="))
    .map((x) => x.slice(3));
  return podpisy.some((p) => p.length === oczekiwany.length && crypto.timingSafeEqual(Buffer.from(p), Buffer.from(oczekiwany)));
}

export const groszy = (zl: number) => Math.round(zl * 100);
