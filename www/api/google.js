// Kalendarz Google i Gmail przez konto usługi działające w imieniu GOOGLE_USER (delegacja w Google Workspace).
const b64 = (bajty) => { let s = ""; for (const b of bajty) s += String.fromCharCode(b); return btoa(s); };
const b64url = (x) => b64(typeof x === "string" ? new TextEncoder().encode(x) : new Uint8Array(x)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

let pamiec = { klucz: "", token: "", do: 0 };

async function token(env) {
  const klucz = `${env.GOOGLE_SA_EMAIL}|${env.GOOGLE_USER}`;
  if (pamiec.klucz === klucz && pamiec.do > Date.now()) return pamiec.token;
  const teraz = Math.floor(Date.now() / 1000);
  const tresc = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64url(JSON.stringify({
    iss: env.GOOGLE_SA_EMAIL, sub: env.GOOGLE_USER, aud: "https://oauth2.googleapis.com/token", iat: teraz, exp: teraz + 3600,
    scope: "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/gmail.send",
  }));
  const pem = env.GOOGLE_SA_KEY.replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
  const k = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const podpis = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", k, new TextEncoder().encode(tresc));
  const r = await fetch(`${env.GOOGLE_OAUTH_URL || "https://oauth2.googleapis.com"}/token`, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${tresc}.${b64url(podpis)}` }),
  });
  if (!r.ok) throw new Error(`Google token: ${r.status}`);
  const j = await r.json();
  pamiec = { klucz, token: j.access_token, do: Date.now() + (j.expires_in - 120) * 1000 };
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
