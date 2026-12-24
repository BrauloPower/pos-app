// API rezerwacji: /api/terminy, /api/rezerwacja, /api/voucher, /api/voucher/sprawdz, /api/status, /api/anuluj, /api/kontakt, /api/stripe, /api/studio/voucher, /api/studio/google, /api/google
import DANE from "../uslugi.json";
import { podziel, wolneTerminy, zajeteGodziny } from "./terminy.js";
import { wydarzenia, dodajWydarzenie, wyslijMail, adresZgody, polaczKonto } from "./google.js";
import { utworzSesje, pobierzSesje, zamknijSesje, podpisPoprawny } from "./stripe.js";

const { ustawienia: U, grupy: GRUPY, uslugi: USLUGI } = DANE;
const MIN = 60000, DZIEN = 86400000;
const MIN_STRIPE = 200; // najmniejsza płatność w Stripe: 2 zł
const WYMAGANE = ["DB", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_USER", "KALENDARZE"];

class Blad extends Error { constructor(status, tekst) { super(tekst); this.status = status; } }
const json = (dane, status = 200) => Response.json(dane, { status, headers: { "Cache-Control": "no-store" } });

const zl = (gr) => (gr / 100).toLocaleString("pl-PL", { minimumFractionDigits: gr % 100 ? 2 : 0, maximumFractionDigits: 2 }) + " zł";
const data = (ms, opcje) => new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", ...opcje }).format(ms);
const kiedy = (ms) => `${data(ms, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, godz. ${data(ms, { hour: "2-digit", minute: "2-digit" })}`;
const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const usluga = (id) => USLUGI.find((u) => u.id === id);
const naZapisy = (u) => !!GRUPY.find((g) => g.nazwa === u.grupa)?.online;
const naMiejscu = (r) => r.cena - r.z_vouchera - r.online;
const naZadatek = (cena) => cena > U.zadatek_powyzej_zl * 100;
const zasada = (r) => `Najpóźniej ${U.zmiana_h} godzin przed wizytą możesz przenieść ją na inny termin albo zmienić usługę i termin.${naZadatek(r.cena) ? " Przy późniejszym odwołaniu zadatek nie podlega zwrotowi." : ""} Od umowy zawartej online możesz odstąpić w ciągu 14 dni, zasady są w regulaminie na naszej stronie.`;
const zabierz = (u) => GRUPY.find((g) => g.nazwa === u?.grupa)?.zabierz;
// Dodatkowe kalendarze prowadzących, z których bierzemy tylko zajęte godziny.
const zajeteKalendarze = (env) => (typeof env.KALENDARZE_ZAJETE === "string" ? JSON.parse(env.KALENDARZE_ZAJETE) : env.KALENDARZE_ZAJETE || []);
const kalendarzId = (env, k) => (typeof env.KALENDARZE === "string" ? JSON.parse(env.KALENDARZE) : env.KALENDARZE)[k];

function tekst(d, pole, max, wymagane = true) {
  const v = typeof d[pole] === "string" ? d[pole].trim().slice(0, max) : "";
  if (wymagane && !v) throw new Blad(400, "Uzupełnij wszystkie wymagane pola.");
  return v;
}
function email(d) {
  const v = tekst(d, "email", 200);
  if (!/^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\]+$/.test(v)) throw new Blad(400, "Sprawdź adres e-mail.");
  return v;
}
function kodVouchera() {
  const Z = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 znaki, bez mylących 0/O i 1/I
  const s = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => Z[b % 32]).join("");
  return `POS-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
const normKod = (k) => { const s = String(k || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^POS/, ""); return s.length === 12 ? `POS-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}` : ""; };
const nowyId = () => crypto.randomUUID().replace(/-/g, "");

// ---------------------------------------------------------------- terminy
// Po wpisaniu do Kalendarza Google decyduje już tylko kalendarz, więc przeniesienie wizyty tam zwalnia starą godzinę.
// Dwie minuty zapasu, bo ktoś mógł pobrać kalendarz tuż przed tym wpisem. ?2 to obecny czas.
const ZAJMUJE = `(status = 'oczekuje' OR (status = 'oplacona' AND (w_kalendarzu = 0 OR w_kalendarzu > ?2 - ${2 * MIN})))`;

async function terminy(env, u) {
  const teraz = Date.now(), koniec = teraz + U.horyzont_dni * DZIEN;
  const kal = kalendarzId(env, u.kalendarz);
  if (!kal) throw new Error(`Brak kalendarza „${u.kalendarz}”`);
  const [zdarzenia, prywatne, { results }] = await Promise.all([
    wydarzenia(env, kal, teraz, koniec),
    Promise.all(zajeteKalendarze(env).map((id) => wydarzenia(env, id, teraz, koniec))),
    env.DB.prepare(`SELECT od, do FROM rezerwacje WHERE kalendarz = ?1 AND do > ?2 AND ${ZAJMUJE}`).bind(u.kalendarz, teraz).all(),
  ]);
  const { okna, zajete } = podziel(zdarzenia, u.haslo);
  return wolneTerminy({ okna, zajete: [...zajete, ...zajeteGodziny(prywatne.flat()), ...results], minuty: u.min, startDo: u.start_do, krotka: U.krotka_wizyta_min, odKiedy: teraz + U.wyprzedzenie_h * 60 * MIN });
}

// ---------------------------------------------------------------- rezerwacja
async function voucherPoKodzie(env, kod) {
  const k = normKod(kod);
  const v = k && await env.DB.prepare("SELECT * FROM vouchery WHERE kod = ? AND status = 'oplacony'").bind(k).first();
  if (!v) throw new Blad(404, "Nie znaleźliśmy takiego vouchera. Sprawdź kod.");
  if (v.wazny_do < Date.now()) throw new Blad(410, `Voucher stracił ważność ${data(v.wazny_do, { dateStyle: "long" })}.`);
  if (v.saldo <= 0) throw new Blad(410, "Ten voucher został już wykorzystany.");
  return v;
}

/**
 * Voucher pokrywa, ile się da. Online płaci się tylko tyle, ile brakuje do zadatku, a resztę na miejscu.
 * Zadatek dotyczy usług droższych niż zadatek_powyzej_zl, tańsze opłaca się w całości. Ta sama zasada jest w public/assets/rezerwacja.js.
 */
function podzialKwoty(cena, saldo) {
  const zadatek = naZadatek(cena) ? U.zadatek_zl * 100 : cena;
  let zV = Math.min(cena, saldo), online = Math.max(0, zadatek - zV);
  if (online > 0 && online < MIN_STRIPE) { online = MIN_STRIPE; zV = Math.min(zV, cena - online); }
  return { zV, online };
}

async function zarezerwuj(env, d, adres) {
  const u = usluga(d.usluga);
  if (!u) throw new Blad(400, "Wybierz usługę.");
  if (!naZapisy(u)) throw new Blad(400, "Na tę usługę umawiamy telefonicznie lub przez formularz.");
  const od = Number(d.start);
  const imie = tekst(d, "imie", 100), mail = email(d), tel = tekst(d, "tel", 30);
  if (tel.replace(/\D/g, "").length < 9) throw new Blad(400, "Sprawdź numer telefonu.");
  if (d.zgoda !== true) throw new Blad(400, "Zaakceptuj regulamin.");
  if (od - Date.now() < 14 * 24 * 60 * MIN && d.szybko !== true) throw new Blad(400, "Zaznacz prośbę o wykonanie usługi przed upływem 14 dni.");
  if (u.warunek && d.warunek !== true) throw new Blad(400, "Potwierdź warunek usługi.");
  // Jeden rodzaj do wyboru (np. rower triathlonowy) wpisujemy sami.
  const rowery = (u.rowery || []).map((opcje, i) => opcje.length === 1 ? opcje[0] : opcje.find((o) => o === d[`rower${i + 1}`]));
  if (rowery.includes(undefined)) throw new Blad(400, "Wybierz rodzaj roweru.");
  const cena = u.cena * 100;
  const v = d.voucher ? await voucherPoKodzie(env, d.voucher) : null;
  if (!(await terminy(env, u)).includes(od)) throw new Blad(409, "Ten termin został właśnie zajęty. Wybierz inny.");

  const id = nowyId(), token = nowyId(), doo = od + u.min * MIN;
  const { zV, online } = podzialKwoty(cena, v ? v.saldo : 0);
  // Jedno polecenie SQL sprawdza kolizję i zapisuje, więc dwie osoby nie zajmą tej samej godziny.
  const wynik = await env.DB.prepare(`INSERT INTO rezerwacje (id, token, usluga, kalendarz, od, do, cena, status, imie, email, tel, uwagi, nip, utworzono, rowery, online)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, 'oczekuje', ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15
    WHERE NOT EXISTS (SELECT 1 FROM rezerwacje WHERE kalendarz = ?4 AND od < ?6 AND do > ?5 AND ${ZAJMUJE.replaceAll("?2", "?13")})`)
    .bind(id, token, u.id, u.kalendarz, od, doo, cena, imie, mail, tel, tekst(d, "uwagi", 1000, false), tekst(d, "nip", 20, false), Date.now(), rowery.join(" + "), online).run();
  if (!wynik.meta.changes) throw new Blad(409, "Ten termin został właśnie zajęty. Wybierz inny.");

  try {
    if (zV) {
      const [pobrano] = await env.DB.batch([
        env.DB.prepare("UPDATE vouchery SET saldo = saldo - ?1 WHERE id = ?2 AND saldo >= ?1").bind(zV, v.id),
        env.DB.prepare("UPDATE rezerwacje SET z_vouchera = ?1, voucher_id = ?2 WHERE id = ?3 AND changes() = 1").bind(zV, v.id, id),
      ]);
      if (!pobrano.meta.changes) throw new Blad(409, "Ten voucher jest właśnie używany w innej rezerwacji.");
    }
    if (!online) {
      await potwierdzRezerwacje(env, id);
      return { ok: true, id, token };
    }
    const s = await utworzSesje(env, {
      rodzaj: "rezerwacja", id, nazwa: (online < cena ? "Zadatek: " : "") + u.nazwa, opis: kiedy(od) + (cena > zV + online ? `. Na miejscu: ${zl(cena - zV - online)}` : ""), kwota: online, email: mail,
      sukces: `${adres}/rezerwacja?ok=${id}.${token}`, powrot: `${adres}/rezerwacja?anulowano=${id}.${token}&usluga=${u.id}`,
    });
    await env.DB.prepare("UPDATE rezerwacje SET sesja = ? WHERE id = ?").bind(s.id, id).run();
    return { url: s.url };
  } catch (e) {
    await zwolnijRezerwacje(env, id);
    throw e;
  }
}

/** Zwalnia nieopłacony termin i oddaje kwotę na voucher. Bezpieczne przy powtórzeniu. */
async function zwolnijRezerwacje(env, id) {
  await env.DB.batch([
    env.DB.prepare("UPDATE rezerwacje SET status = 'anulowana' WHERE id = ? AND status = 'oczekuje'").bind(id),
    env.DB.prepare("UPDATE vouchery SET saldo = saldo + (SELECT z_vouchera FROM rezerwacje WHERE id = ?1) WHERE changes() = 1 AND id = (SELECT voucher_id FROM rezerwacje WHERE id = ?1)").bind(id),
  ]);
}

async function potwierdzRezerwacje(env, id) {
  const { meta } = await env.DB.prepare("UPDATE rezerwacje SET status = 'oplacona' WHERE id = ? AND status = 'oczekuje'").bind(id).run();
  if (!meta.changes) {
    const r = await env.DB.prepare("SELECT status FROM rezerwacje WHERE id = ?").bind(id).first();
    if (r?.status === "anulowana") await doStudia(env, "Wpłata do anulowanej rezerwacji", `<p>Wpłynęła płatność za anulowaną rezerwację ${h(id)}. Sprawdź ją w Stripe i zwróć pieniądze albo ustal termin z klientem.</p>`);
  }
  await dokonczRezerwacje(env, id).catch((e) => console.error("Dokończę później:", e.message));
}

const list = (tytul, tresc) => `<div style="font:16px/1.6 Arial,sans-serif;color:#10213f;max-width:560px"><h2 style="color:#081a3a">${tytul}</h2>${tresc}<p style="color:#5b6b85;font-size:14px;margin-top:28px">Power of Science Performance Lab<br>ul. Kustronia 12, 43-300 Bielsko-Biała<br>+48 608 223 379 · +48 536 225 567</p></div>`;
const MAIL_OPIEKA = "kontakt@powerofscience.pl"; // zgłoszenia do opieki trenerskiej
const doStudia = (env, temat, tresc, odpowiedz, adres) => wyslijMail(env, { do: adres || env.MAIL_STUDIO || env.GOOGLE_USER, temat, html: list(h(temat), tresc), odpowiedz });
const tabela = (w) => `<table cellpadding="6">${w.filter(([, v]) => v).map(([k, v]) => `<tr><td style="color:#5b6b85">${k}</td><td style="white-space:pre-line"><b>${h(v)}</b></td></tr>`).join("")}</table>`;

/** Blokada na minutę, żeby webhook i zadanie cykliczne nie wysłały tego samego dwa razy. */
const zajmij = (env, tab, id) => env.DB.prepare(`UPDATE ${tab} SET blokada = ?1 WHERE id = ?2 AND blokada < ?3 AND wyslano = 0 RETURNING *`).bind(Date.now() + MIN, id, Date.now()).first();

async function dokonczRezerwacje(env, id) {
  const r = await zajmij(env, "rezerwacje", id);
  if (!r || r.status !== "oplacona") return;
  const u = usluga(r.usluga) || { nazwa: r.usluga };
  const zaplacono = [r.z_vouchera && `voucher ${zl(r.z_vouchera)}`, r.online && `online ${zl(r.online)}`].filter(Boolean).join(" + ");
  const reszta = naMiejscu(r);
  const dla = r.voucher_id && (await env.DB.prepare("SELECT dla FROM vouchery WHERE id = ?").bind(r.voucher_id).first())?.dla;
  if (!r.w_kalendarzu) {
    await dodajWydarzenie(env, kalendarzId(env, r.kalendarz), {
      id: `pos${r.id}`, summary: `${u.nazwa} · ${r.imie}`, location: "ul. Kustronia 12, 43-300 Bielsko-Biała",
      description: [`Telefon: ${r.tel}`, `E-mail: ${r.email}`, r.rowery && `Rower: ${r.rowery}`, `Zapłacono: ${zaplacono}`, dla && `Voucher imienny dla: ${dla}`, reszta && `Do zapłaty na miejscu: ${zl(reszta)}`, r.nip && `NIP: ${r.nip}`, r.uwagi && `Uwagi: ${r.uwagi}`].filter(Boolean).join("\n"),
      start: { dateTime: new Date(r.od).toISOString() }, end: { dateTime: new Date(r.do).toISOString() }, attendees: [{ email: r.email, displayName: r.imie }],
    });
    await env.DB.prepare("UPDATE rezerwacje SET w_kalendarzu = ? WHERE id = ?").bind(Date.now(), id).run();
  }
  const wiersze = [["Usługa", u.nazwa], ["Rower", r.rowery], ["Termin", kiedy(r.od)], ["Cena", zl(r.cena)], ["Zapłacono", zaplacono], ["Do zapłaty na miejscu", reszta && zl(reszta)]];
  await wyslijMail(env, {
    do: r.email, temat: `Rezerwacja potwierdzona: ${u.nazwa}`,
    html: list("Do zobaczenia w studiu!", `<p>Cześć ${h(r.imie)}, Twoja rezerwacja jest potwierdzona.</p>${tabela(wiersze)}${zabierz(u) ? `<p><b>Co zabrać:</b> ${h(zabierz(u))}</p>` : ""}<p>Chcesz coś zmienić? Zadzwoń albo odpowiedz na tę wiadomość. ${zasada(r)}</p>`),
  });
  await env.DB.prepare("UPDATE rezerwacje SET wyslano = 1 WHERE id = ?").bind(id).run();
  await doStudia(env, `Nowa rezerwacja: ${u.nazwa}`, tabela([...wiersze, ["Klient", r.imie], ["Telefon", r.tel], ["E-mail", r.email], ["NIP", r.nip], ["Uwagi", r.uwagi]]), r.email);
}

// ---------------------------------------------------------------- vouchery
async function kupVoucher(env, d, adres) {
  const u = d.usluga ? usluga(d.usluga) : null;
  if (d.usluga && !u) throw new Blad(400, "Wybierz usługę.");
  const kwota = u ? u.cena : Number(d.kwota);
  if (!Number.isInteger(kwota) || (!u && (kwota < U.voucher_min_zl || kwota > U.voucher_max_zl))) throw new Blad(400, `Podaj kwotę od ${U.voucher_min_zl} do ${U.voucher_max_zl} zł.`);
  const imie = tekst(d, "imie", 100), mail = email(d);
  if (d.zgoda !== true) throw new Blad(400, "Zaakceptuj regulamin.");
  if (!["imienny", "bezimienny"].includes(d.rodzaj)) throw new Blad(400, "Wybierz voucher imienny albo bezimienny.");
  const dla = d.rodzaj === "imienny" ? tekst(d, "dla", 100) : "";
  const id = nowyId(), token = nowyId(), nazwa = u ? u.nazwa : `Voucher na ${kwota} zł`;
  await env.DB.prepare("INSERT INTO vouchery (id, token, nazwa, kwota, status, imie, email, dla, zyczenia, nip, utworzono) VALUES (?, ?, ?, ?, 'oczekuje', ?, ?, ?, ?, ?, ?)")
    .bind(id, token, nazwa, kwota * 100, imie, mail, dla, tekst(d, "zyczenia", 300, false), tekst(d, "nip", 20, false), Date.now()).run();
  const s = await utworzSesje(env, {
    rodzaj: "voucher", id, nazwa: u ? `Voucher: ${nazwa}` : nazwa, opis: "Power of Science Performance Lab", kwota: kwota * 100, email: mail,
    sukces: `${adres}/voucher?ok=${id}.${token}`, powrot: `${adres}/voucher?anulowano=${id}.${token}`,
  });
  await env.DB.prepare("UPDATE vouchery SET sesja = ? WHERE id = ?").bind(s.id, id).run();
  return { url: s.url };
}

async function potwierdzVoucher(env, id, adres) {
  const wazny = new Date(); wazny.setMonth(wazny.getMonth() + U.voucher_miesiace);
  await env.DB.prepare("UPDATE vouchery SET status = 'oplacony', kod = ?, saldo = kwota, wazny_do = ? WHERE id = ? AND status != 'oplacony'").bind(kodVouchera(), wazny.getTime(), id).run();
  await dokonczVoucher(env, id, adres).catch((e) => console.error("Dokończę później:", e.message));
}

async function dokonczVoucher(env, id, adres) {
  const v = await zajmij(env, "vouchery", id);
  if (!v || v.status !== "oplacony") return;
  const wiersze = [["Voucher", v.nazwa], ["Wartość", zl(v.kwota)], ["Kod", v.kod], ["Ważny do", data(v.wazny_do, { dateStyle: "long" })]];
  await wyslijMail(env, {
    do: v.email, temat: "Twój voucher Power of Science",
    html: list("Voucher gotowy", `<p>Cześć ${h(v.imie)}, dziękujemy za zakup.</p>${tabela(wiersze)}<p><a href="${adres}/voucher?ok=${v.id}.${v.token}">Otwórz voucher do wydruku lub zapisania jako PDF</a></p><p>Bikefitting zarezerwujesz z tym kodem na stronie, a na pozostałe usługi umów się telefonicznie lub przez formularz: <a href="${adres}/rezerwacja">${adres}/rezerwacja</a></p>`),
  });
  await env.DB.prepare("UPDATE vouchery SET wyslano = 1 WHERE id = ?").bind(id).run();
  await doStudia(env, `Sprzedany voucher: ${v.nazwa}`, tabela([...wiersze.filter(([k]) => k !== "Kod"), ["Kupujący", v.imie], ["E-mail", v.email], ["NIP", v.nip]]), v.email);
}

// ---------------------------------------------------------------- status, anulowanie, webhook
async function znajdz(env, ref) {
  const [id, token] = String(ref || "").split(".");
  if (!id || !token) throw new Blad(400, "Nieprawidłowy odnośnik.");
  for (const tab of ["rezerwacje", "vouchery"]) {
    const w = await env.DB.prepare(`SELECT * FROM ${tab} WHERE id = ? AND token = ?`).bind(id, token).first();
    if (w) return { tab, w };
  }
  throw new Blad(404, "Nie znaleźliśmy tej rezerwacji.");
}

/** Uzgadnia nieopłacony wpis ze Stripe: opłacony potwierdza, wygasły zwalnia. */
async function uzgodnij(env, tab, w, adres) {
  if (w.status !== "oczekuje") return;
  const s = w.sesja && await pobierzSesje(env, w.sesja);
  if (s?.payment_status === "paid") return tab === "rezerwacje" ? potwierdzRezerwacje(env, w.id) : potwierdzVoucher(env, w.id, adres);
  if (s ? s.status === "expired" : w.utworzono < Date.now() - 5 * MIN) return zwolnij(env, tab, w.id);
}
const zwolnij = (env, tab, id) => tab === "rezerwacje" ? zwolnijRezerwacje(env, id)
  : env.DB.prepare("UPDATE vouchery SET status = 'anulowany' WHERE id = ? AND status = 'oczekuje'").bind(id).run();

async function status(env, ref, adres) {
  const { tab, w: stary } = await znajdz(env, ref);
  await uzgodnij(env, tab, stary, adres);
  const { w } = await znajdz(env, ref);
  if (tab === "vouchery") return { rodzaj: "voucher", status: w.status, nazwa: w.nazwa, kwota: w.kwota, kod: w.kod, dla: w.dla, zyczenia: w.zyczenia, wazny_do: w.wazny_do, email: w.email };
  return { rodzaj: "rezerwacja", status: w.status, nazwa: usluga(w.usluga)?.nazwa, od: w.od, email: w.email, na_miejscu: naMiejscu(w), zabierz: zabierz(usluga(w.usluga)) };
}

async function anuluj(env, ref) {
  const { tab, w } = await znajdz(env, ref);
  if (w.status !== "oczekuje") return { status: w.status };
  // Najpierw zamykamy płatność w Stripe. Jeśli się nie da (np. właśnie opłacona), nic nie zwalniamy.
  if (w.sesja) await zamknijSesje(env, w.sesja).catch(() => { throw new Blad(409, "Tej płatności nie można już anulować."); });
  await zwolnij(env, tab, w.id);
  return { status: "anulowana" };
}

async function webhook(req, env, adres) {
  const cialo = await req.text();
  if (!(await podpisPoprawny(cialo, req.headers.get("Stripe-Signature"), env.STRIPE_WEBHOOK_SECRET))) throw new Blad(400, "Zły podpis.");
  const { type, data: { object: s } } = JSON.parse(cialo);
  const { rodzaj, id } = s.metadata || {};
  if (!id || !type.startsWith("checkout.session.") || !["rezerwacja", "voucher"].includes(rodzaj)) return { ok: true };
  if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(type) && s.payment_status === "paid")
    await (rodzaj === "voucher" ? potwierdzVoucher(env, id, adres) : potwierdzRezerwacje(env, id));
  if (["checkout.session.expired", "checkout.session.async_payment_failed"].includes(type))
    await zwolnij(env, rodzaj === "voucher" ? "vouchery" : "rezerwacje", id);
  return { ok: true };
}

/** Co 5 minut: uzgadnia porzucone płatności i ponawia nieudane wpisy do kalendarza oraz maile. */
export async function sprzatanie(env) {
  if (WYMAGANE.some((k) => !env[k])) return;
  const adres = env.ADRES;
  const bezpiecznie = (f) => f.catch((e) => console.error(e.message));
  for (const [tab, dokoncz, gotowy] of [["rezerwacje", dokonczRezerwacje, "oplacona"], ["vouchery", dokonczVoucher, "oplacony"]]) {
    const stare = await env.DB.prepare(`SELECT * FROM ${tab} WHERE status = 'oczekuje' AND utworzono < ? LIMIT 20`).bind(Date.now() - 5 * MIN).all();
    for (const w of stare.results) await bezpiecznie(uzgodnij(env, tab, w, adres));
    const zalegle = await env.DB.prepare(`SELECT id FROM ${tab} WHERE status = ? AND wyslano = 0 LIMIT 20`).bind(gotowy).all();
    for (const { id } of zalegle.results) await bezpiecznie(dokoncz(env, id, adres));
  }
}

const skrot = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

/** Dla prowadzących: sprawdzenie vouchera i odpisanie kwoty, gdy klient umówił się telefonicznie. */
async function sprawdzHaslo(env, d) {
  if (!env.HASLO_STUDIA || env.HASLO_STUDIA.length < 12) throw new Blad(503, "Hasło studia nie jest jeszcze ustawione.");
  const [a, b] = await Promise.all([skrot(String(d.haslo || "")), skrot(env.HASLO_STUDIA)]);
  if (a.reduce((r, x, i) => r | (x ^ b[i]), 0)) throw new Blad(403, "Nieprawidłowe hasło.");
}
async function studioVoucher(env, d) {
  await sprawdzHaslo(env, d);
  const v = await voucherPoKodzie(env, d.kod);
  const opis = (saldo) => ({ kod: v.kod, nazwa: v.nazwa, dla: v.dla, saldo, wazny_do: v.wazny_do });
  if (d.kwota === undefined) return opis(v.saldo);
  if (!Number.isInteger(d.kwota) || d.kwota <= 0 || d.kwota > v.saldo) throw new Blad(400, `Wpisz kwotę od 0,01 zł do ${zl(v.saldo)}.`);
  const za = tekst(d, "za", 200);
  // saldo widziane przez prowadzącego musi się zgadzać, więc podwójne kliknięcie nie odpisze kwoty dwa razy
  const r = await env.DB.prepare("UPDATE vouchery SET saldo = saldo - ?1 WHERE id = ?2 AND saldo = ?3 RETURNING saldo").bind(d.kwota, v.id, d.saldo ?? -1).first();
  if (!r) throw new Blad(409, "Stan vouchera właśnie się zmienił. Sprawdź kod jeszcze raz.");
  await doStudia(env, `Voucher ${v.kod}: odpisano ${zl(d.kwota)}`, tabela([["Voucher", v.nazwa], ["Dla", v.dla], ["Za co", za], ["Odpisano", zl(d.kwota)], ["Zostało", zl(r.saldo)]])).catch((e) => console.error("Mail o voucherze:", e.message));
  return opis(r.saldo);
}

async function kontakt(env, d) {
  if (d.www) return { ok: true }; // pułapka na boty
  const imie = tekst(d, "imie", 100), mail = email(d);
  const co = tekst(d, "usluga", 80, false) || "Inne";
  await doStudia(env, `Zapytanie ze strony: ${co}`, tabela([["Imię i nazwisko", imie], ["E-mail", mail], ["Telefon", tekst(d, "tel", 30, false)], ["Wiadomość", tekst(d, "msg", 12000, false)]]), mail, co.startsWith("Opieka trenerska") ? MAIL_OPIEKA : "");
  return { ok: true };
}

export async function api(req, env) {
  const url = new URL(req.url), sciezka = url.pathname.slice(4), adres = env.ADRES || url.origin;
  try {
    // formularz i łączenie konta Google nie potrzebują Stripe ani kalendarza
    const potrzebne = ["/kontakt", "/google", "/studio/google"].includes(sciezka) ? WYMAGANE.filter((k) => k === "DB" || k.startsWith("GOOGLE_")) : WYMAGANE;
    if (potrzebne.some((k) => !env[k])) throw new Blad(503, "Rezerwacje online ruszą wkrótce. Zadzwoń lub napisz do nas.");
    if (req.method === "GET") {
      if (sciezka === "/terminy") {
        const u = usluga(url.searchParams.get("usluga"));
        if (!u) throw new Blad(404, "Nie ma takiej usługi.");
        return json({ terminy: naZapisy(u) ? await terminy(env, u) : [] });
      }
      if (sciezka === "/google") return Response.redirect(`${adres}/studio?google=${await polaczKonto(env, adres, url.searchParams)}`, 302);
      if (sciezka === "/status") return json(await status(env, url.searchParams.get("ref"), adres));
      throw new Blad(404, "Nie znaleziono.");
    }
    if (req.method !== "POST") throw new Blad(405, "Niedozwolona metoda.");
    if (sciezka === "/stripe") return json(await webhook(req, env, adres));
    if (env.LIMIT && !(await env.LIMIT.limit({ key: req.headers.get("CF-Connecting-IP") || "?" })).success) throw new Blad(429, "Za dużo prób. Odczekaj minutę.");
    const d = await req.json().catch(() => null);
    if (!d || typeof d !== "object") throw new Blad(400, "Nieprawidłowe dane.");
    if (sciezka === "/rezerwacja") return json(await zarezerwuj(env, d, adres));
    if (sciezka === "/voucher") return json(await kupVoucher(env, d, adres));
    if (sciezka === "/voucher/sprawdz") { const v = await voucherPoKodzie(env, d.kod); return json({ nazwa: v.nazwa, saldo: v.saldo, wazny_do: v.wazny_do }); }
    if (sciezka === "/studio/voucher") return json(await studioVoucher(env, d));
    if (sciezka === "/studio/google") { await sprawdzHaslo(env, d); return json({ url: await adresZgody(env, adres) }); }
    if (sciezka === "/anuluj") return json(await anuluj(env, d.ref));
    if (sciezka === "/kontakt") return json(await kontakt(env, d));
    throw new Blad(404, "Nie znaleziono.");
  } catch (e) {
    if (e instanceof Blad) return json({ blad: e.message }, e.status);
    console.error(e.stack || e);
    return json({ blad: "Coś poszło nie tak po naszej stronie. Spróbuj ponownie albo zadzwoń." }, 500);
  }
}
