// Test całej ścieżki na lokalnym Workerze (wrangler dev) z udawanym Google i Stripe. Uruchom: node test/api.test.mjs
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { createHmac } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { polnoc, podziel, wolneTerminy, zajeteGodziny } from "../api/terminy.js";

const WWW = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WRANGLER = (process.env.WRANGLER || "npx wrangler").split(" ");
const PORT = 8899, ATRAPA = 8898, URL_ = `http://127.0.0.1:${PORT}`, SEKRET = "whsec_test";

// --- terminy: jednostkowo
assert.equal(new Date(polnoc("2027-01-15")).toISOString(), "2027-01-14T23:00:00.000Z");
assert.equal(new Date(polnoc("2027-07-15")).toISOString(), "2027-07-14T22:00:00.000Z");
{
  const dt = (a) => ({ dateTime: a });
  const z = [
    { summary: "Wolne", start: dt("2027-01-15T09:00:00+01:00"), end: dt("2027-01-15T11:00:00+01:00") },
    { summary: "WOLNE: bikefitting", start: dt("2027-01-15T11:00:00+01:00"), end: dt("2027-01-15T12:00:00+01:00") },
    { summary: "wolne: trening", start: dt("2027-01-15T12:00:00+01:00"), end: dt("2027-01-15T15:00:00+01:00") },
    { summary: "Dentysta", start: dt("2027-01-15T09:00:00+01:00"), end: dt("2027-01-15T09:30:00+01:00") },
    { summary: "Wolne", start: dt("2027-01-16T09:00:00+01:00"), end: dt("2027-01-16T12:00:00+01:00") },
    { summary: "Urlop", start: { date: "2027-01-16" }, end: { date: "2027-01-17" } },
  ];
  const t = wolneTerminy({ ...podziel(z, "bikefitting"), minuty: 90, krotka: 90, odKiedy: 0 }).map((x) => new Date(x).toISOString().slice(0, 16));
  assert.deepEqual(t, ["2027-01-15T10:00"]);
  // okno 3 h: jeden fitting albo dwie krótkie wizyty co 1,5 h; zajęta połowa zostawia drugą, ale blokuje fitting
  const okno = { okna: [{ od: 0, do: 180 * 60000 }], krotka: 90, odKiedy: 0 }, pol = [{ od: 0, do: 90 * 60000 }];
  assert.deepEqual(wolneTerminy({ ...okno, zajete: [], minuty: 180 }), [0]);
  assert.deepEqual(wolneTerminy({ ...okno, zajete: [], minuty: 90 }), [0, 90 * 60000]);
  assert.deepEqual(wolneTerminy({ ...okno, zajete: [], minuty: 60 }), [0, 90 * 60000]);
  assert.deepEqual(wolneTerminy({ ...okno, zajete: pol, minuty: 90 }), [90 * 60000]);
  assert.deepEqual(wolneTerminy({ ...okno, zajete: pol, minuty: 180 }), []);
  // dwa rowery (4,5 h): po 9:00 zostaje z okna 12:30 tylko krótka wizyta o 14:00, a o 14:30 i 16:00 nie ma ich wcale
  const g = (x) => Date.parse(`2027-01-05T${x}:00+01:00`), w = (x) => ({ od: g(x), do: g(x) + 180 * 60000 }), dwa = [{ od: g("09:00"), do: g("13:30") }];
  assert.deepEqual(wolneTerminy({ okna: [w("12:30")], zajete: dwa, minuty: 180, krotka: 90, odKiedy: 0 }), []);
  assert.deepEqual(wolneTerminy({ okna: [w("12:30")], zajete: dwa, minuty: 90, krotka: 90, odKiedy: 0 }), [g("14:00")]);
  assert.deepEqual(wolneTerminy({ okna: ["09:00", "12:30", "14:30", "16:00"].map(w), zajete: [], minuty: 270, krotka: 90, odKiedy: 0, startDo: "13:00" }), [g("09:00"), g("12:30")]);
  // prywatny kalendarz: liczą się tylko wydarzenia z godziną, oznaczone jako zajęte
  assert.deepEqual(zajeteGodziny([z[3], z[5], { ...z[3], transparency: "transparent" }, { ...z[3], status: "cancelled" }]).length, 1);
}

// --- atrapa Google i Stripe
const jutro = Math.ceil(Date.now() / 86400000) * 86400000 + 2 * 86400000 + 8 * 3600000; // 08:00 UTC za ok. 3 dni
const kal = Array.from({ length: 7 }, (_, i) => ({ id: `o${i}`, summary: "Wolne", start: { dateTime: new Date(jutro + i * 3600000).toISOString() }, end: { dateTime: new Date(jutro + (i + 1) * 3600000).toISOString() } }));
const prywatny = [];
const sesje = {}, maile = [];
let gmailPada = false;
createServer(async (req, res) => {
  let c = ""; for await (const x of req) c += x;
  const u = new URL(req.url, "http://x"), odp = (o, s = 200) => { res.writeHead(s, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
  if (u.pathname === "/token") {
    const p = new URLSearchParams(c);
    if (p.get("client_id") !== "id" || p.get("client_secret") !== "tajne") return odp({ error: "invalid_client" }, 401);
    if (p.get("grant_type") === "refresh_token") return p.get("refresh_token") === "odswiez" ? odp({ access_token: "t", expires_in: 3600 }) : odp({ error: "invalid_grant" }, 400);
    const [email, zakres] = p.get("code").split("|");
    return odp({ access_token: "t", expires_in: 3600, refresh_token: "odswiez", scope: zakres, id_token: `x.${Buffer.from(JSON.stringify({ email, email_verified: true })).toString("base64url")}.x` });
  }
  if (req.headers.authorization && u.pathname.includes("/calendar") && req.headers.authorization !== "Bearer t") return odp({}, 401);
  if (u.pathname.includes("/messages/send")) { if (gmailPada) return odp({}, 500); maile.push(Buffer.from(JSON.parse(c).raw, "base64url").toString()); return odp({}); }
  if (u.pathname.includes("/events")) {
    if (req.method === "GET") return odp({ items: u.pathname.includes("/calendars/prywatny/") ? prywatny : kal });
    const w = JSON.parse(c); if (kal.some((k) => k.id === w.id)) return odp({}, 409); kal.push(w); return odp(w);
  }
  const m = /^\/v1\/checkout\/sessions(?:\/([^/]+))?(\/expire)?$/.exec(u.pathname);
  if (!m) return odp({}, 404);
  if (!m[1]) { const p = new URLSearchParams(c), id = `cs_${Object.keys(sesje).length}`; sesje[id] = { id, status: "open", payment_status: "unpaid", kwota: +p.get("line_items[0][price_data][unit_amount]"), metadata: { rodzaj: p.get("metadata[rodzaj]"), id: p.get("metadata[id]") }, sukces: p.get("success_url"), url: `https://stripe.test/${id}` }; return odp(sesje[id]); }
  const s = sesje[m[1]];
  if (m[2]) { if (s.status !== "open") return odp({ error: { message: "nie" } }, 400); s.status = "expired"; }
  return odp(s);
}).listen(ATRAPA);

// --- lokalny Worker
const dir = mkdtempSync(join(tmpdir(), "pos-")), stan = join(dir, "stan"), plik = join(dir, "test.env");
writeFileSync(plik, Object.entries({
  ADRES: URL_, STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: SEKRET, GOOGLE_CLIENT_ID: "id", GOOGLE_USER: "studio@example.com",
  GOOGLE_CLIENT_SECRET: "tajne", KALENDARZE: '{"studio":"s"}', KALENDARZE_ZAJETE: '["prywatny"]', HASLO_STUDIA: 'haslo-do-testu',
  STRIPE_API_URL: `http://127.0.0.1:${ATRAPA}`, GOOGLE_API_URL: `http://127.0.0.1:${ATRAPA}`, GOOGLE_OAUTH_URL: `http://127.0.0.1:${ATRAPA}`,
}).map(([k, v]) => `${k}='${v}'`).join("\n"));
const cfg = ["-c", join(WWW, "wrangler.live.toml")];
const w = (args) => execFileSync(WRANGLER[0], [...WRANGLER.slice(1), ...args], { cwd: WWW, encoding: "utf8" });
w(["d1", "execute", "pos-rezerwacje", "--local", "--persist-to", stan, "--file", join(WWW, "schema.sql"), ...cfg]);
const sql = (q) => JSON.parse(w(["d1", "execute", "pos-rezerwacje", "--local", "--persist-to", stan, "--json", "--command", q, ...cfg]))[0].results;
const dev = spawn(WRANGLER[0], [...WRANGLER.slice(1), "dev", "--local", "--port", String(PORT), "--persist-to", stan, "--env-file", plik, ...cfg], { cwd: WWW, detached: true });
let log = ""; dev.stdout.on("data", (x) => (log += x)); dev.stderr.on("data", (x) => (log += x));
const koniec = (kod) => { try { process.kill(-dev.pid); } catch {} process.exit(kod); };
process.on("uncaughtException", (e) => { console.error(e, "\n", log.slice(-3000)); koniec(1); });
process.on("unhandledRejection", (e) => { console.error(e, "\n", log.slice(-3000)); koniec(1); });
for (let i = 0; !(await fetch(`${URL_}/rezerwacja`).then((r) => r.ok, () => false)); i++) { assert(i < 60, "Worker nie wstał"); await new Promise((r) => setTimeout(r, 500)); }

const get = async (s) => (await fetch(URL_ + "/api" + s)).json();
const post = async (s, d) => { const r = await fetch(URL_ + "/api" + s, { method: "POST", headers: { "CF-Connecting-IP": `10.0.0.${post.n = (post.n || 0) + 1}` }, body: JSON.stringify(d) }); return { s: r.status, ...(await r.json()) }; };
const hook = (s, type = "checkout.session.completed", sekret = SEKRET) => { const c = JSON.stringify({ type, data: { object: s } }), t = Math.floor(Date.now() / 1000); return fetch(URL_ + "/api/stripe", { method: "POST", body: c, headers: { "Stripe-Signature": `t=${t},v1=${createHmac("sha256", sekret).update(`${t}.${c}`).digest("hex")}` } }); };
const ost = () => Object.values(sesje).at(-1), ref = (s) => new URL(s.sukces).searchParams.get("ok");
const os = { imie: "Jan <b>Próbny</b>", email: "jan@example.com", tel: "600 100 200", zgoda: true, szybko: true };

// łączenie konta Google: hasło, właściwe konto, oba uprawnienia, jednorazowy stan
{
  const zakresy = "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/gmail.send";
  const zgoda = async () => new URL((await post("/studio/google", { haslo: "haslo-do-testu" })).url).searchParams;
  const wroc = async (state, kod) => new URL((await fetch(`${URL_}/api/google?${new URLSearchParams({ state, ...(kod && { code: kod }) })}`, { redirect: "manual" })).headers.get("location")).searchParams.get("google");
  assert.equal((await fetch(`${URL_}/api/terminy?usluga=fit-szosa`)).status, 500);
  assert.equal((await post("/studio/google", { haslo: "zle" })).s, 403);
  const z = await zgoda();
  assert.equal(z.get("redirect_uri"), `${URL_}/api/google`); assert.equal(z.get("access_type"), "offline");
  assert.equal(await wroc("obcy", `studio@example.com|${zakresy}`), "wygaslo");
  assert.equal(await wroc(z.get("state"), `studio@example.com|${zakresy}`), "wygaslo");
  assert.equal(await wroc((await zgoda()).get("state")), "odmowa");
  assert.equal(await wroc((await zgoda()).get("state"), `obcy@example.com|${zakresy}`), "konto");
  assert.equal(await wroc((await zgoda()).get("state"), `studio@example.com|${zakresy.split(" ")[0]}`), "zakres");
  const dobry = (await zgoda()).get("state");
  assert.equal(await wroc(dobry, `studio@example.com|${zakresy}`), "ok");
  assert.equal(await wroc(dobry, `studio@example.com|${zakresy}`), "wygaslo");
  assert(!JSON.stringify(sql("SELECT * FROM ustawienia")).includes("odswiez"));
}
let { terminy: T } = await get("/terminy?usluga=fit-szosa");
assert.equal(T.length, 7); assert.equal(T[0], jutro);
// wizyta w prywatnym kalendarzu zasłania termin, wpis całodniowy nie
const dzien = new Date(jutro).toISOString().slice(0, 10);
prywatny.push({ summary: "Wyjazd", start: { date: dzien }, end: { date: new Date(jutro + 86400000).toISOString().slice(0, 10) } });
assert.equal((await get("/terminy?usluga=fit-szosa")).terminy.length, 7);
prywatny.push({ summary: "Fitting", start: { dateTime: new Date(jutro).toISOString() }, end: { dateTime: new Date(jutro + 3600000).toISOString() } });
assert.equal((await get("/terminy?usluga=fit-szosa")).terminy[0], jutro + 3600000);
assert.equal((await post("/rezerwacja", { ...os, usluga: "fit-szosa", rower1: "Gravelowy", start: jutro })).s, 409);
prywatny.length = 0;
// dwie osoby naraz na ten sam termin: jedna wygrywa
const para = await Promise.all([1, 2].map(() => post("/rezerwacja", { ...os, usluga: "fit-szosa", rower1: "Gravelowy", start: jutro })));
assert.deepEqual(para.map((x) => x.s).sort(), [200, 409]);
const s1 = ost(); assert.equal(s1.kwota, 10000);
assert.equal((await get("/terminy?usluga=fit-szosa")).terminy[0], jutro + 3 * 3600000);
assert.equal((await hook(s1, undefined, "zly")).status, 400);
assert.equal((await get(`/status?ref=${ref(s1)}`)).status, "oczekuje");
// płatność, webhook dwa razy: jedno wydarzenie, jeden mail do klienta i jeden do studia
s1.payment_status = "paid"; s1.status = "complete";
await Promise.all([hook(s1), hook(s1)]); await hook(s1);
assert.equal((await get(`/status?ref=${ref(s1)}`)).status, "oplacona");
assert.equal(kal.length, 8); assert.match(kal[7].description, /Rower: Gravelowy\nZapłacono: online 100 zł\nDo zapłaty na miejscu: 650 zł/); assert.equal(maile.length, 2);
assert(!Buffer.from(maile[0].split("\r\n\r\n")[1], "base64").toString().includes("<b>Próbny"));
// anulowanie zwalnia termin, opłaconej nie da się anulować
assert.equal((await post("/rezerwacja", { ...os, usluga: "fit-konsultacja", rower1: "Enduro", start: jutro + 3 * 3600000 })).s, 200);
assert.equal((await post("/anuluj", { ref: ref(ost()) })).status, "anulowana");
assert((await get("/terminy?usluga=fit-konsultacja")).terminy.includes(jutro + 3 * 3600000));
assert.equal((await post("/anuluj", { ref: ref(s1) })).status, "oplacona");
// voucher: zakup, częściowe użycie z dopłatą, zwrot po wygaśnięciu, pełne użycie
assert.equal((await post("/voucher", { ...os, kwota: 5 })).s, 400);
assert.equal((await post("/voucher", { ...os, kwota: 500 })).s, 400);
assert.equal((await post("/voucher", { ...os, kwota: 500, rodzaj: "imienny" })).s, 400);
assert.equal((await post("/voucher", { ...os, kwota: 500, rodzaj: "bezimienny", dla: "Ola" })).s, 200); assert.equal((await get(`/status?ref=${ref(ost())}`)).dla, "");
assert.equal((await post("/voucher", { ...os, kwota: 500, rodzaj: "imienny", dla: "Ola" })).s, 200);
const sv = ost(); sv.payment_status = "paid"; sv.status = "complete"; await hook(sv);
const { kod } = await get(`/status?ref=${ref(sv)}`); assert.match(kod, /^POS-(\w{4}-){2}\w{4}$/);
const saldo = async () => (await post("/voucher/sprawdz", { kod: kod.toLowerCase() })).saldo;
assert.equal(await saldo(), 50000);
// na voucherze zostaje 60 zł: brakuje 40 zł do zadatku, reszta na miejscu
sql(`UPDATE vouchery SET saldo = 6000`);
assert.equal((await post("/rezerwacja", { ...os, usluga: "fit-szosa", rower1: "Gravelowy", start: jutro + 3 * 3600000, voucher: kod })).s, 200);
const s2 = ost(); assert.equal(s2.kwota, 4000); assert.equal((await post("/voucher/sprawdz", { kod })).s, 410);
s2.status = "expired"; await Promise.all([hook(s2, "checkout.session.expired"), hook(s2, "checkout.session.expired")]);
assert.equal(await saldo(), 6000); sql(`UPDATE vouchery SET saldo = 50000`);
gmailPada = true;
const pelna = await post("/rezerwacja", { ...os, usluga: "fit-konsultacja", rower1: "Enduro", start: jutro + 3 * 3600000, voucher: kod });
assert.equal(pelna.ok, true); assert.equal(await saldo(), 20000); assert.equal(kal.length, 9); assert.match(kal[8].description, /Voucher imienny dla: Ola/);
// mail padł: zadanie cykliczne wysyła go później, bez drugiego wpisu w kalendarzu
gmailPada = false; const przed = maile.length;
sql("UPDATE rezerwacje SET blokada = 0"); await fetch(`${URL_}/cdn-cgi/handler/scheduled`); await new Promise((r) => setTimeout(r, 1500));
assert.equal(maile.length, przed + 2); assert.equal(kal.length, 9);
// zgubiony webhook: zadanie cykliczne samo sprawdza Stripe
await post("/rezerwacja", { ...os, usluga: "fit-konsultacja", rower1: "Enduro", start: jutro + 5 * 3600000 });
const s3 = ost(); s3.payment_status = "paid"; s3.status = "complete";
sql("UPDATE rezerwacje SET utworzono = utworzono - 600000 WHERE status = 'oczekuje'"); await fetch(`${URL_}/cdn-cgi/handler/scheduled`); await new Promise((r) => setTimeout(r, 1500));
assert.equal(kal.length, 10);
// prowadzący odpisuje kwotę z vouchera; dwa kliknięcia naraz odpisują raz
{
  const st = (x) => post("/studio/voucher", { haslo: "haslo-do-testu", kod, ...x });
  assert.equal((await post("/studio/voucher", { haslo: "zle", kod })).s, 403);
  assert.equal((await post("/studio/voucher", { kod })).s, 403);
  assert.equal((await st({})).saldo, 20000);
  assert.equal((await st({ kwota: 20001, saldo: 20000, za: "badanie" })).s, 400);
  assert.equal((await st({ kwota: 5000, saldo: 30000, za: "badanie" })).s, 409); // prowadzący widział stary stan
  assert.equal((await st({ kwota: -5, saldo: 20000, za: "badanie" })).s, 400);
  const dwa = await Promise.all([1, 2].map(() => st({ kwota: 15000, saldo: 20000, za: "badanie" })));
  assert.equal(dwa.filter((x) => x.s === 200).length, 1); assert.equal(await saldo(), 5000);
}
// zapisy online są tylko na usługi fittingowe
assert.equal((await post("/rezerwacja", { ...os, usluga: "badanie", start: jutro + 6 * 3600000 })).s, 400);
assert.deepEqual((await get("/terminy?usluga=badanie")).terminy, []);
// walidacja
assert.equal((await post("/rezerwacja", { ...os, usluga: "fit-2", rower1: "Enduro", start: jutro })).blad, "Wybierz rodzaj roweru.");
assert.equal((await post("/rezerwacja", { ...os, usluga: "fit-szosa", rower1: "Triathlonowy lub TT", start: jutro })).s, 400);
assert.equal((await post("/rezerwacja", { ...os, usluga: "fit-wkladki", start: jutro + 60000 })).s, 409);
assert.equal((await post("/rezerwacja", { ...os, email: "a@b.pl,c@d.pl", usluga: "fit-wkladki", start: jutro })).s, 400);
assert.equal((await post("/kontakt", { imie: "Ala", email: "ala@example.com", msg: `Cel: maraton\nHistoria: ${"x".repeat(9000)}\nkoniec` })).s, 200);
{
  const html = Buffer.from(maile.at(-1).split("\r\n\r\n")[1], "base64").toString();
  assert.match(html, /white-space:pre-line"><b>Cel: maraton\nHistoria: x{9000}\nkoniec</);
}
assert.equal((await post("/kontakt", { imie: "Ala", email: "ala@example.com", usluga: "Opieka trenerska: kolarstwo", msg: "x" })).s, 200);
assert.match(maile.at(-1), /^To: .*kontakt@powerofscience\.pl/m);
assert.equal((await post("/rezerwacja", { ...os, szybko: false, usluga: "fit-wkladki", start: jutro })).blad, "Zaznacz prośbę o wykonanie usługi przed upływem 14 dni.");
assert.equal((await fetch(`${URL_}/rezerwacja`)).status, 200);
console.log("OK: wszystkie sprawdzenia przeszły");
koniec(0);
