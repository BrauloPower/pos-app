import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { podpisPoprawny, sekret } from "@/lib/stripe";
import { zapiszMetode, zapiszWplateOnline, kwotaPL } from "@/lib/platnosci";
import { powiadom, trenerzyGlowni } from "@/lib/push";

// Zdarzenia Stripe: opłacone sesje Checkout (także asynchroniczne – BLIK, P24) i płatności automatyczne.
export async function POST(req: NextRequest) {
  const cialo = await req.text();
  const podpis = req.headers.get("stripe-signature") ?? "";
  const sekretWebhooka = await sekret("stripe_webhook_secret");
  if (!sekretWebhooka || !podpisPoprawny(cialo, podpis, sekretWebhooka)) {
    return NextResponse.json({ blad: "Nieprawidłowy podpis" }, { status: 400 });
  }
  const zd = JSON.parse(cialo) as { type: string; data: { object: Record<string, unknown> } };
  const o = zd.data.object;
  const meta = (o.metadata ?? {}) as Record<string, string>;
  const ids = (meta.charge_ids ?? "").split(",").filter(Boolean);
  const admin = createAdminClient();

  try {
    if ((zd.type === "checkout.session.completed" && o.payment_status === "paid") || zd.type === "checkout.session.async_payment_succeeded") {
      const kwota = Number(o.amount_total ?? 0) / 100;
      const nowa = meta.athlete_id && kwota > 0 && (await zapiszWplateOnline(admin, meta.athlete_id, kwota, ids, { platnosc: (o.payment_intent as string | null) ?? (o.id as string), sesja: o.id as string }));
      if (meta.zapamietaj === "1" && o.payment_intent && meta.athlete_id) await zapiszMetode(admin, meta.athlete_id, o.payment_intent as string);
      if (nowa) {
        const { data: p } = await admin.from("profiles").select("first_name, last_name").eq("id", meta.athlete_id).maybeSingle();
        await powiadom(await trenerzyGlowni(), "alerty", {
          title: "Wpłata online",
          body: `${[p?.first_name, p?.last_name].filter(Boolean).join(" ")}: ${kwotaPL(kwota)}`,
          url: `/trener/platnosci?z=${meta.athlete_id}`,
        });
      }
    } else if (zd.type === "payment_intent.succeeded" && meta.zrodlo === "auto") {
      const kwota = Number(o.amount_received ?? o.amount ?? 0) / 100;
      if (meta.athlete_id && kwota > 0) await zapiszWplateOnline(admin, meta.athlete_id, kwota, ids, { platnosc: o.id as string });
    }
  } catch (e) {
    return NextResponse.json({ blad: e instanceof Error ? e.message : "błąd" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
