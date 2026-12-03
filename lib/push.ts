import "server-only";
import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

// Web Push bez zewnętrznych bibliotek: VAPID (RFC 8292) + szyfrowanie aes128gcm (RFC 8291).
// Klucze VAPID są w Supabase Vault – generuje je serwer przy pierwszym użyciu.

export type RodzajPowiadomienia = "chat" | "komunikaty" | "plan" | "alerty";
export interface Powiadomienie {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

const b64u = (b: Buffer) => b.toString("base64url");
const zB64u = (s: string) => Buffer.from(s, "base64url");

type Klucze = { publicKey: string; privateJwk: crypto.JsonWebKey };
let pamiec: Klucze | null = null;

/** Klucze VAPID z Vault (tworzy przy pierwszym użyciu). */
export async function kluczeVapid(admin: SupabaseClient = createAdminClient()): Promise<Klucze> {
  if (pamiec) return pamiec;
  const { data } = await admin.rpc("klucze_vapid");
  if (data && (data as Klucze).publicKey) return (pamiec = data as Klucze);
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwk = publicKey.export({ format: "jwk" });
  const surowy = Buffer.concat([Buffer.from([4]), zB64u(jwk.x!), zB64u(jwk.y!)]);
  const nowe: Klucze = { publicKey: b64u(surowy), privateJwk: privateKey.export({ format: "jwk" }) };
  await admin.rpc("ustaw_klucze_vapid", { p_klucze: nowe });
  // jeśli w międzyczasie zapisał je ktoś inny – bierzemy tamte
  const { data: zapisane } = await admin.rpc("klucze_vapid");
  return (pamiec = (zapisane as Klucze) ?? nowe);
}

function hmac(klucz: Buffer, dane: Buffer): Buffer {
  return crypto.createHmac("sha256", klucz).update(dane).digest();
}

/** Szyfrowanie treści dla subskrypcji (aes128gcm, jeden rekord). */
export function zaszyfruj(tresc: Buffer, p256dh: string, auth: string, salt = crypto.randomBytes(16), ephemeral?: crypto.ECDH) {
  const uaPublic = zB64u(p256dh);
  const authSecret = zB64u(auth);
  const ecdh = ephemeral ?? crypto.createECDH("prime256v1");
  if (!ephemeral) ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const sekret = ecdh.computeSecret(uaPublic);
  const prkKey = hmac(authSecret, sekret);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "binary")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01", "binary")).subarray(0, 12);
  const szyfr = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const zaszyfrowane = Buffer.concat([szyfr.update(Buffer.concat([tresc, Buffer.from([2])])), szyfr.final(), szyfr.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, zaszyfrowane]);
}

function jwtVapid(endpoint: string, k: Klucze, kontakt: string): string {
  const naglowek = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const tresc = b64u(
    Buffer.from(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: kontakt }))
  );
  const klucz = crypto.createPrivateKey({ key: k.privateJwk, format: "jwk" });
  const podpis = crypto.sign("sha256", Buffer.from(`${naglowek}.${tresc}`), { key: klucz, dsaEncoding: "ieee-p1363" });
  return `${naglowek}.${tresc}.${b64u(podpis)}`;
}

/** Wysyła jedno powiadomienie; zwraca status HTTP usługi push. */
export async function wyslijDoSubskrypcji(sub: { endpoint: string; p256dh: string; auth: string }, p: Powiadomienie, k: Klucze): Promise<number> {
  const kontakt = `mailto:${process.env.PUSH_KONTAKT || "powiadomienia@powerofscience.pl"}`;
  const cialo = zaszyfruj(Buffer.from(JSON.stringify(p)), sub.p256dh, sub.auth);
  const odp = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwtVapid(sub.endpoint, k, kontakt)}, k=${k.publicKey}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "normal",
    },
    body: new Uint8Array(cialo),
  });
  return odp.status;
}

/**
 * Powiadomienie do użytkowników (z uwzględnieniem ich ustawień).
 * Błędy nie przerywają akcji, która je wywołała.
 */
export async function powiadom(userIds: string[], rodzaj: RodzajPowiadomienia, p: Powiadomienie): Promise<void> {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (!ids.length) return;
  try {
    const admin = createAdminClient();
    const [{ data: subs }, { data: prefs }] = await Promise.all([
      admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").in("user_id", ids),
      admin.from("notification_prefs").select("*").in("user_id", ids),
    ]);
    if (!subs?.length) return;
    const wylaczone = new Set((prefs ?? []).filter((x) => x[rodzaj] === false).map((x) => x.user_id as string));
    const k = await kluczeVapid(admin);
    const doUsuniecia: number[] = [];
    await Promise.all(
      subs
        .filter((s) => !wylaczone.has(s.user_id as string))
        .map(async (s) => {
          try {
            const status = await wyslijDoSubskrypcji(s as { endpoint: string; p256dh: string; auth: string }, p, k);
            if (status === 404 || status === 410) doUsuniecia.push(s.id as number);
          } catch {
            // pojedyncza subskrypcja – pomijamy
          }
        })
    );
    if (doUsuniecia.length) await admin.from("push_subscriptions").delete().in("id", doUsuniecia);
  } catch {
    // brak kluczy / sieci – powiadomienie przepada, akcja się udaje
  }
}

/** Ustawienia powiadomień użytkownika (domyślnie wszystko włączone). */
export async function preferencje(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase.from("notification_prefs").select("chat, komunikaty, plan, alerty").eq("user_id", userId).maybeSingle();
  return (data as { chat: boolean; komunikaty: boolean; plan: boolean; alerty: boolean } | null) ?? { chat: true, komunikaty: true, plan: true, alerty: true };
}

/** Identyfikatory aktywnych trenerów głównych (adresaci alertów). */
export async function trenerzyGlowni(): Promise<string[]> {
  const { data } = await createAdminClient().from("profiles").select("id").eq("role", "head_coach").eq("is_active", true);
  return (data ?? []).map((x) => x.id as string);
}
