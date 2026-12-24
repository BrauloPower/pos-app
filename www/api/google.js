// Kalendarz Google i Gmail w imieniu jednego konta (GOOGLE_USER). Właściciel łączy je raz na stronie /studio.
const b64 = (bajty) => { let s = ""; for (const b of bajty) s += String.fromCharCode(b); return btoa(s); };
const b64url = (x) => b64(typeof x === "string" ? new TextEncoder().encode(x) : new Uint8Array(x)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const zB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const ZAKRESY = ["https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/gmail.send"];
const powrot = (adres) => `${adres}/api/google`;
let pamiec = { klucz: "", token: "", do: 0 };

// Token odświeżania leży w bazie zaszyfrowany, więc sama kopia bazy nie daje dostępu do konta.
const szyfr = async (env) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`pos|${env.GOOGLE_CLIENT_SECRET}`)), "AES-GCM", false, ["encrypt", "decrypt"]);
const zapisz = (env, klucz, wartosc) => env.DB.prepare("INSERT INTO ustawienia (klucz, wartosc) VALUES (?1, ?2) ON CONFLICT (klucz) DO UPDATE SET wartosc = ?2").bind(klucz, wartosc).run();

async function zapytajOToken(env, pola) {
  const r = await fetch(`${env.GOOGLE_OAUTH_URL || "https://oauth2.googleapis.com"}/token`, {
    method: "POST", body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...pola }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Google token: ${r.status} ${j.error || ""}${j.error === "invalid_grant" ? " (połącz konto ponownie na /studio)" : ""}`);
  return j;
}

/** Adres strony Google, na której właściciel zezwala na dostęp. */
export async function adresZgody(env, adres) {
  const stan = b64url(crypto.getRandomValues(new Uint8Array(24)));
  await zapisz(env, "google_stan", `${stan}|${Date.now() + 600000}`);
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: powrot(adres), response_type: "code", access_type: "offline", prompt: "consent",
    login_hint: env.GOOGLE_USER, scope: ["openid", "email", ...ZAKRESY].join(" "), state: stan,
  })}`;
}

/** Powrót z Google: zwraca "ok" albo powód, dla którego konto nie zostało połączone. */
export async function polaczKonto(env, adres, q) {
  const zapisany = await env.DB.prepare("DELETE FROM ustawienia WHERE klucz = 'google_stan' RETURNING wartosc").first();
  const [stan, wazny] = (zapisany?.wartosc || "").split("|");
  if (!stan || stan !== q.get("state") || Number(wazny) < Date.now()) return "wygaslo";
  if (!q.get("code")) return "odmowa";
  const j = await zapytajOToken(env, { grant_type: "authorization_code", code: q.get("code"), redirect_uri: powrot(adres) });
  const kto = JSON.parse(new TextDecoder().decode(zB64(j.id_token.split(".")[1])));
  if (!kto.email_verified || kto.email.toLowerCase() !== env.GOOGLE_USER.toLowerCase()) return "konto";
  if (!j.refresh_token || ZAKRESY.some((z) => !(j.scope || "").split(" ").includes(z))) return "zakres";
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const tajne = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await szyfr(env), new TextEncoder().encode(j.refresh_token));
  await zapisz(env, "google_token", `${b64url(iv)}.${b64url(tajne)}`);
  pamiec = { klucz: "", token: "", do: 0 };
  return "ok";
}

async function token(env) {
  const w = await env.DB.prepare("SELECT wartosc FROM ustawienia WHERE klucz = 'google_token'").first();
  if (!w) throw new Error("Konto Google nie jest połączone (/studio)");
  if (pamiec.klucz === w.wartosc && pamiec.do > Date.now()) return pamiec.token;
  const [iv, tajne] = w.wartosc.split(".").map(zB64);
  const odswiez = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await szyfr(env), tajne));
  const j = await zapytajOToken(env, { grant_type: "refresh_token", refresh_token: odswiez });
  pamiec = { klucz: w.wartosc, token: j.access_token, do: Date.now() + (j.expires_in - 120) * 1000 };
  return j.access_token;
}

async function google(env, sciezka, opcje = {}) {
  return fetch(`${env.GOOGLE_API_URL || "https://www.googleapis.com"}${sciezka}`, {
    ...opcje, headers: { Authorization: `Bearer ${await token(env)}`, "Content-Type": "application/json" },
  });
}

export async function wydarzenia(env, kalendarz, od, doo) {
  const wynik = [];
  let strona = "";
  do {
    const q = new URLSearchParams({
      timeMin: new Date(od).toISOString(), timeMax: new Date(doo).toISOString(), singleEvents: "true", maxResults: "2500",
      fields: "nextPageToken,items(status,summary,transparency,start,end)", ...(strona && { pageToken: strona }),
    });
    const r = await google(env, `/calendar/v3/calendars/${encodeURIComponent(kalendarz)}/events?${q}`);
    if (!r.ok) throw new Error(`Kalendarz: ${r.status}`);
    const j = await r.json();
    wynik.push(...(j.items || []));
    strona = j.nextPageToken || "";
  } while (strona);
  return wynik;
}

/** Id wydarzenia jest stałe dla rezerwacji, więc ponowna próba nie utworzy duplikatu (409 = już jest). */
export async function dodajWydarzenie(env, kalendarz, w) {
  const r = await google(env, `/calendar/v3/calendars/${encodeURIComponent(kalendarz)}/events?sendUpdates=all`, { method: "POST", body: JSON.stringify(w) });
  if (!r.ok && r.status !== 409) throw new Error(`Kalendarz, zapis: ${r.status}`);
}

const naglowek = (s) => `=?UTF-8?B?${b64(new TextEncoder().encode(String(s).replace(/[\r\n]+/g, " ")))}?=`;

export async function wyslijMail(env, { do: odbiorca, temat, html, odpowiedz }) {
  const mime = [
    `From: ${naglowek("Power of Science")} <${env.GOOGLE_USER}>`, `To: ${odbiorca}`, ...(odpowiedz ? [`Reply-To: ${odpowiedz}`] : []),
    `Subject: ${naglowek(temat)}`, "MIME-Version: 1.0", "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "",
    b64(new TextEncoder().encode(html)).replace(/.{76}/g, "$&\r\n"),
  ].join("\r\n");
  const r = await google(env, "/gmail/v1/users/me/messages/send", { method: "POST", body: JSON.stringify({ raw: b64url(mime) }) });
  if (!r.ok) throw new Error(`Gmail: ${r.status}`);
}
