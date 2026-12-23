// Stripe Checkout przez REST. Kwoty w groszach.
function koduj(o, prefiks = "") {
  return Object.entries(o).filter(([, v]) => v !== undefined && v !== null).flatMap(([k, v]) => {
    const klucz = prefiks ? `${prefiks}[${k}]` : k;
    return typeof v === "object" ? koduj(v, klucz) : [`${encodeURIComponent(klucz)}=${encodeURIComponent(v)}`];
  });
}

async function stripe(env, metoda, sciezka, dane, idempotencja) {
  const r = await fetch(`${env.STRIPE_API_URL || "https://api.stripe.com"}/v1${sciezka}`, {
    method: metoda,
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded",
      ...(idempotencja && { "Idempotency-Key": idempotencja }),
    },
    body: dane ? koduj(dane).join("&") : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Stripe ${r.status}: ${j.error?.message || ""}`);
  return j;
}

export const utworzSesje = (env, { rodzaj, id, nazwa, opis, kwota, email, sukces, powrot }) =>
  stripe(env, "POST", "/checkout/sessions", {
    mode: "payment", locale: "pl", customer_email: email, client_reference_id: id,
    payment_method_types: ["card", "blik"],
    line_items: [{ quantity: 1, price_data: { currency: "pln", unit_amount: kwota, product_data: { name: nazwa, description: opis } } }],
    metadata: { rodzaj, id }, payment_intent_data: { description: nazwa, metadata: { rodzaj, id } },
    success_url: sukces, cancel_url: powrot,
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60, // Stripe wymaga co najmniej 30 minut
  }, `sesja-${id}`);

export const pobierzSesje = (env, id) => stripe(env, "GET", `/checkout/sessions/${encodeURIComponent(id)}`);
export const zamknijSesje = (env, id) => stripe(env, "POST", `/checkout/sessions/${encodeURIComponent(id)}/expire`);

export async function podpisPoprawny(cialo, naglowek, sekret, teraz = Date.now()) {
  const pary = (naglowek || "").split(",").map((x) => [x.slice(0, x.indexOf("=")).trim(), x.slice(x.indexOf("=") + 1)]);
  const t = Number(pary.find(([k]) => k === "t")?.[1]);
  if (!t || Math.abs(teraz / 1000 - t) > 300) return false;
  const klucz = await crypto.subtle.importKey("raw", new TextEncoder().encode(sekret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  for (const [k, v] of pary) {
    if (k !== "v1" || !/^[0-9a-f]{64}$/.test(v)) continue;
    const bajty = Uint8Array.from(v.match(/../g), (h) => parseInt(h, 16));
    if (await crypto.subtle.verify("HMAC", klucz, bajty, new TextEncoder().encode(`${t}.${cialo}`))) return true;
  }
  return false;
}
