"use server";

import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { kluczeVapid, powiadom } from "@/lib/push";

type Wynik = { ok?: string; blad?: string };

export async function kluczPubliczny(): Promise<string | null> {
  const ja = await getCurrentProfile();
  if (!ja) return null;
  try {
    return (await kluczeVapid()).publicKey;
  } catch {
    return null;
  }
}

export async function zapiszSubskrypcje(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent: string): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja) return { blad: "Zaloguj się ponownie." };
  if (!/^https:\/\//.test(sub?.endpoint ?? "") || !sub.keys?.p256dh || !sub.keys?.auth) return { blad: "Nieprawidłowa subskrypcja." };
  const supabase = await createClient();
  // ten sam endpoint mógł należeć do innego konta na tym urządzeniu
  await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    user_id: ja.id,
    endpoint: sub.endpoint,
    p256dh: sub.keys.p256dh,
    auth: sub.keys.auth,
    user_agent: userAgent.slice(0, 200),
  });
  return error ? { blad: "Nie udało się włączyć powiadomień na tym urządzeniu." } : { ok: "Powiadomienia włączone na tym urządzeniu." };
}

export async function usunSubskrypcje(endpoint: string): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja) return {};
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", ja.id);
  return { ok: "Powiadomienia wyłączone na tym urządzeniu." };
}

export async function zapiszPreferencje(p: { chat: boolean; komunikaty: boolean; plan: boolean; alerty: boolean }): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja) return { blad: "Zaloguj się ponownie." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("notification_prefs")
    .upsert({ user_id: ja.id, chat: !!p.chat, komunikaty: !!p.komunikaty, plan: !!p.plan, alerty: !!p.alerty, updated_at: new Date().toISOString() });
  return error ? { blad: "Nie udało się zapisać." } : { ok: "Zapisano." };
}

export async function powiadomienieProbne(): Promise<Wynik> {
  const ja = await getCurrentProfile();
  if (!ja) return { blad: "Zaloguj się ponownie." };
  await powiadom([ja.id], "komunikaty", { title: "Performance Lab", body: "Powiadomienia działają 👍", url: "/" });
  return { ok: "Wysłano powiadomienie próbne." };
}
