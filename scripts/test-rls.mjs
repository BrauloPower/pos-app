// Test dostępu (RLS) na prawdziwej bazie Supabase.
// Tworzy 4 tymczasowe konta testowe, sprawdza kto co widzi, a na końcu je usuwa.
// Użycie: npm run test:rls
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anonKey || !serviceKey) {
  console.error("Uzupełnij .env.local (URL, ANON_KEY, SERVICE_ROLE_KEY).");
  process.exit(1);
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const sufiks = randomBytes(4).toString("hex");
const haslo = randomBytes(18).toString("base64url");
const konta = {
  trener: { email: `rls-trener-${sufiks}@example.com`, role: "head_coach" },
  motoryczny: { email: `rls-motoryczny-${sufiks}@example.com`, role: "sc_coach" },
  zawodnik1: { email: `rls-zawodnik1-${sufiks}@example.com`, role: "athlete" },
  zawodnik2: { email: `rls-zawodnik2-${sufiks}@example.com`, role: "athlete" },
};

let bledy = 0;
const sprawdz = (warunek, opis) => {
  console.log(`${warunek ? "✓" : "✗"} ${opis}`);
  if (!warunek) bledy++;
};

async function zaloguj(email) {
  const c = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: haslo });
  if (error) throw new Error(`Logowanie ${email}: ${error.message}`);
  return c;
}

const ids = {};
try {
  // Rejestracja bez zaproszenia musi się nie udać
  const obcy = await admin.auth.admin.createUser({ email: `rls-obcy-${sufiks}@example.com`, password: haslo, email_confirm: true });
  sprawdz(!!obcy.error, "konto bez zaproszenia zostaje odrzucone");
  if (obcy.data?.user) await admin.auth.admin.deleteUser(obcy.data.user.id);

  for (const k of ["trener", "zawodnik1", "zawodnik2", "motoryczny"]) {
    const { email, role } = konta[k];
    const athlete_ids = k === "motoryczny" ? [ids.zawodnik1] : [];
    const { error: e1 } = await admin.from("invitations").insert({ email, role, athlete_ids });
    if (e1) throw new Error(`Zaproszenie ${k}: ${e1.message}`);
    const { data, error } = await admin.auth.admin.createUser({ email, password: haslo, email_confirm: true });
    if (error) throw new Error(`Konto ${k}: ${error.message}`);
    ids[k] = data.user.id;
  }

  const zawodnik1 = await zaloguj(konta.zawodnik1.email);
  const motoryczny = await zaloguj(konta.motoryczny.email);
  const trener = await zaloguj(konta.trener.email);

  // --- Zawodnik
  const z1Profile = await zawodnik1.from("profiles").select("id").in("id", [ids.zawodnik1, ids.zawodnik2]);
  sprawdz(z1Profile.data?.length === 1 && z1Profile.data[0].id === ids.zawodnik1, "zawodnik widzi tylko swój profil (nie innego zawodnika)");
  const z1Ap = await zawodnik1.from("athlete_profiles").select("athlete_id").in("athlete_id", [ids.zawodnik1, ids.zawodnik2]);
  sprawdz(z1Ap.data?.length === 1, "zawodnik widzi tylko swój profil zawodnika");
  const z1Rola = await zawodnik1.from("profiles").update({ role: "head_coach" }).eq("id", ids.zawodnik1);
  sprawdz(!!z1Rola.error, "zawodnik nie może zmienić sobie roli");
  const z1Inv = await zawodnik1.from("invitations").select("id");
  sprawdz((z1Inv.data ?? []).length === 0, "zawodnik nie widzi zaproszeń");
  const z1ZgodaObca = await zawodnik1.from("consents").insert({ user_id: ids.zawodnik2, type: "health_data", granted: true });
  sprawdz(!!z1ZgodaObca.error, "zawodnik nie zapisze zgody za kogoś innego");
  const z1Zgoda = await zawodnik1.from("consents").insert({ user_id: ids.zawodnik1, type: "health_data", granted: true });
  sprawdz(!z1Zgoda.error, "zawodnik zapisuje własną zgodę");
  await zawodnik1.from("app_settings").update({ company: {} }).eq("id", 1);
  const ust = await admin.from("app_settings").select("company").eq("id", 1).single();
  sprawdz(!!ust.data?.company?.name, "zawodnik nie zmienia ustawień aplikacji");
  const z1Przyp = await zawodnik1.from("sc_assignments").insert({ sc_coach_id: ids.motoryczny, athlete_id: ids.zawodnik2 });
  sprawdz(!!z1Przyp.error, "zawodnik nie przypisuje zawodników trenerowi motorycznemu");

  // --- Trener motoryczny
  const scProfile = await motoryczny.from("profiles").select("id").in("id", [ids.zawodnik1, ids.zawodnik2]);
  sprawdz(scProfile.data?.length === 1 && scProfile.data[0].id === ids.zawodnik1, "trener motoryczny widzi tylko przypisanego zawodnika");
  const scAp = await motoryczny.from("athlete_profiles").select("athlete_id");
  sprawdz((scAp.data ?? []).length === 0, "trener motoryczny nie widzi danych z profilu zawodnika");
  const scZgody = await motoryczny.from("consents").select("id");
  sprawdz((scZgody.data ?? []).length === 0, "trener motoryczny nie widzi zgód");
  const scInv = await motoryczny.from("invitations").select("id");
  sprawdz((scInv.data ?? []).length === 0, "trener motoryczny nie widzi zaproszeń");
  const scSam = await motoryczny.from("sc_assignments").insert({ sc_coach_id: ids.motoryczny, athlete_id: ids.zawodnik2 });
  sprawdz(!!scSam.error, "trener motoryczny nie przypisze sobie zawodnika");

  // --- Trener główny
  const trProfile = await trener.from("profiles").select("id").in("id", Object.values(ids));
  sprawdz(trProfile.data?.length === 4, "trener główny widzi wszystkich");
  const trZgody = await trener.from("consents").select("id").eq("user_id", ids.zawodnik1);
  sprawdz((trZgody.data ?? []).length === 1, "trener główny widzi zgody zawodnika");
  const trPrzyp = await trener.from("sc_assignments").insert({ sc_coach_id: ids.motoryczny, athlete_id: ids.zawodnik2 });
  sprawdz(!trPrzyp.error, "trener główny przypisuje zawodnika trenerowi motorycznemu");
  const scPo = await motoryczny.from("profiles").select("id").in("id", [ids.zawodnik1, ids.zawodnik2]);
  sprawdz(scPo.data?.length === 2, "po przypisaniu trener motoryczny widzi obu zawodników");

  // --- Etap 2: treningi, wellness, alerty, obciążenie
  const dzien = new Date().toISOString().slice(0, 10);
  await admin.from("activities").insert([
    { id: `rls-a1-${sufiks}`, athlete_id: ids.zawodnik1, start_local: `${dzien}T08:00:00`, day: dzien, training_load: 100, moving_time: 3600 },
    { id: `rls-a2-${sufiks}`, athlete_id: ids.zawodnik2, start_local: `${dzien}T08:00:00`, day: dzien, training_load: 80, moving_time: 3000 },
  ]);
  await admin.from("wellness").insert({ athlete_id: ids.zawodnik1, day: dzien, hrv: 60 });
  await admin.from("alerts").insert([
    { athlete_id: ids.zawodnik1, rule_key: "rpe", day: dzien, title: "RPE", dedupe_key: `rls-rpe-${sufiks}` },
    { athlete_id: ids.zawodnik1, rule_key: "hrv_dev", day: dzien, title: "HRV", dedupe_key: `rls-hrv-${sufiks}` },
  ]);
  const z1Akt = await zawodnik1.from("activities").select("id");
  sprawdz(z1Akt.data?.length === 1, "zawodnik widzi tylko swoje treningi");
  const scAkt = await motoryczny.from("activities").select("id");
  sprawdz((scAkt.data ?? []).length === 0, "trener motoryczny nie widzi szczegółów treningów");
  const scWell = await motoryczny.from("wellness").select("day");
  sprawdz((scWell.data ?? []).length === 0, "trener motoryczny nie widzi wellness");
  const scAl = await motoryczny.from("alerts").select("rule_key").eq("athlete_id", ids.zawodnik1);
  sprawdz((scAl.data ?? []).length === 1 && scAl.data[0].rule_key === "rpe", "trener motoryczny widzi tylko alerty treningowe (bez HRV)");
  const scObc = await motoryczny.rpc("load_by_day", { p_from: dzien, p_to: dzien });
  sprawdz((scObc.data ?? []).length === 2, "trener motoryczny widzi obciążenie przypisanych zawodników");
  const z1Obc = await zawodnik1.rpc("load_by_day", { p_from: dzien, p_to: dzien });
  sprawdz((z1Obc.data ?? []).length === 1, "zawodnik widzi tylko swoje obciążenie");
  const z1Reg = await zawodnik1.from("alert_rules").update({ threshold: 1 }).eq("key", "rpe").select("key");
  sprawdz((z1Reg.data ?? []).length === 0, "zawodnik nie zmienia progów alertów");
  const trWell = await trener.from("wellness").select("day").eq("athlete_id", ids.zawodnik1);
  sprawdz((trWell.data ?? []).length === 1, "trener główny widzi wellness");

  // --- Ocena treningu przez zawodnika
  const [a1, a2] = [`rls-a1-${sufiks}`, `rls-a2-${sufiks}`];
  const z1Oc = await zawodnik1.from("activity_feedback").upsert({ activity_id: a1, athlete_id: ids.zawodnik1, feel: 8, fatigue: 6, comment: "test" });
  sprawdz(!z1Oc.error, "zawodnik ocenia swój trening");
  const z1OcObca = await zawodnik1.from("activity_feedback").upsert({ activity_id: a2, athlete_id: ids.zawodnik1, feel: 8 });
  sprawdz(!!z1OcObca.error, "zawodnik nie oceni cudzego treningu");
  const z2Oc = await zawodnik2.from("activity_feedback").upsert({ activity_id: a2, athlete_id: ids.zawodnik2, feel: 8 });
  sprawdz(!!z2Oc.error, "bez zgody na dane o zdrowiu oceny nie da się zapisać");
  const z2OcCzyta = await zawodnik2.from("activity_feedback").select("activity_id");
  sprawdz((z2OcCzyta.data ?? []).length === 0, "zawodnik nie widzi cudzych ocen");
  const scOc = await motoryczny.from("activity_feedback").select("activity_id");
  sprawdz((scOc.data ?? []).length === 0, "trener motoryczny nie widzi ocen treningów");
  const trOc = await trener.from("activities").select("id, activity_feedback(feel, comment)").eq("id", a1).single();
  sprawdz([trOc.data?.activity_feedback].flat()[0]?.feel === 8, "trener główny widzi ocenę przy treningu");

  // --- Etap 3: plan, biblioteka, notatki, zawody
  const trPlan = await trener.from("plan_items").insert({ athlete_id: ids.zawodnik1, day: dzien, name: "Test", sport: "Ride", tss_est: 50, duration_secs: 3600 }).select("id");
  sprawdz(!trPlan.error, "trener główny dodaje trening do planu");
  const z1Plan = await zawodnik1.from("plan_items").select("id");
  sprawdz(z1Plan.data?.length === 1, "zawodnik widzi swój plan");
  const z2Plan = await zawodnik2.from("plan_items").select("id");
  sprawdz((z2Plan.data ?? []).length === 0, "zawodnik nie widzi planu innego zawodnika");
  const z1PlanDod = await zawodnik1.from("plan_items").insert({ athlete_id: ids.zawodnik1, day: dzien, name: "Sam", sport: "Ride" });
  sprawdz(!!z1PlanDod.error, "zawodnik nie dopisuje sobie treningów do planu");
  const scPlan = await motoryczny.from("plan_items").select("id");
  sprawdz((scPlan.data ?? []).length === 0, "trener motoryczny nie widzi szczegółów planu");
  const scObc3 = await motoryczny.rpc("load_by_day", { p_from: dzien, p_to: dzien });
  sprawdz((scObc3.data ?? []).some((x) => x.athlete_id === ids.zawodnik1 && Number(x.planned_load) === 50), "trener motoryczny widzi obciążenie zaplanowane");
  const z1Bib = await zawodnik1.from("workout_library").select("id").limit(1);
  sprawdz((z1Bib.data ?? []).length === 0 && (await zawodnik1.from("workout_categories").select("id")).data?.length === 0, "zawodnik nie widzi biblioteki treningów");

  const d = new Date(dzien + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const pon = d.toISOString().slice(0, 10);
  const z1Not = await zawodnik1.from("weekly_notes").insert({ athlete_id: ids.zawodnik1, week_start: pon, wellbeing: 4, realization_text: "ok" });
  sprawdz(!z1Not.error, "zawodnik zapisuje notatkę tygodniową");
  const z2Not = await zawodnik2.from("weekly_notes").insert({ athlete_id: ids.zawodnik1, week_start: pon, wellbeing: 1, realization_text: "x" });
  sprawdz(!!z2Not.error, "zawodnik nie zapisze notatki za kogoś innego");
  const scNot = await motoryczny.from("weekly_notes").select("week_start");
  sprawdz((scNot.data ?? []).length === 0, "trener motoryczny nie widzi notatek");
  const trNot = await trener.from("weekly_notes").select("week_start").eq("athlete_id", ids.zawodnik1);
  sprawdz((trNot.data ?? []).length === 1, "trener główny widzi notatkę");

  const z1Race = await zawodnik1
    .from("races")
    .insert({ athlete_id: ids.zawodnik1, name: "Start", day: dzien, priority: "A", proposed_priority: "B", created_by: ids.zawodnik1 })
    .select("id, priority");
  sprawdz(!z1Race.error && z1Race.data?.[0]?.priority === null, "zawodnik dodaje zawody, ale nie ustawia priorytetu");
  const raceAl = await admin.from("alerts").select("id").eq("dedupe_key", `race:${z1Race.data?.[0]?.id}`);
  sprawdz((raceAl.data ?? []).length === 1, "zawody dodane przez zawodnika = alert dla trenera");
  const trRace = await trener.from("races").update({ priority: "A" }).eq("id", z1Race.data?.[0]?.id).select("priority");
  sprawdz(trRace.data?.[0]?.priority === "A", "trener główny ustawia priorytet zawodów");
  const scRace = await motoryczny.from("races").select("id").eq("athlete_id", ids.zawodnik1);
  sprawdz((scRace.data ?? []).length === 1, "trener motoryczny widzi zawody przypisanych zawodników");
  const z2Race = await zawodnik2.from("races").select("id");
  sprawdz((z2Race.data ?? []).length === 0, "zawodnik nie widzi zawodów innego zawodnika");

  // --- Etap 4: czat, grupy, komunikaty, badania, push
  const gr = await trener.from("chat_groups").insert({ name: `RLS ${sufiks}` }).select("id").single();
  sprawdz(!gr.error, "trener główny tworzy grupę");
  const grId = gr.data?.id;
  await trener.from("chat_group_members").insert([
    { group_id: grId, user_id: ids.zawodnik1 },
    { group_id: grId, user_id: ids.zawodnik2 },
    { group_id: grId, user_id: ids.motoryczny, is_coach: true },
  ]);
  const konw = await admin.from("conversations").select("id").eq("group_id", grId).single();
  const kId = konw.data?.id;
  const kanal = await trener.from("messages").insert({ conversation_id: kId, sender_id: ids.trener, body: "do wszystkich" });
  sprawdz(!kanal.error, "trener pisze do całej grupy");
  const z1Kanal = await zawodnik1.from("messages").insert({ conversation_id: kId, sender_id: ids.zawodnik1, body: "do wszystkich?" });
  sprawdz(!!z1Kanal.error, "zawodnik nie pisze do całej grupy");
  const z1Odp = await zawodnik1.from("messages").insert({ conversation_id: kId, sender_id: ids.zawodnik1, thread_athlete_id: ids.zawodnik1, body: "odpowiedź" });
  sprawdz(!z1Odp.error, "zawodnik odpowiada w grupie (prywatnie do trenera)");
  const z1Obcy = await zawodnik1.from("messages").insert({ conversation_id: kId, sender_id: ids.zawodnik1, thread_athlete_id: ids.zawodnik2, body: "x" });
  sprawdz(!!z1Obcy.error, "zawodnik nie pisze w wątku innego zawodnika");
  const z2Widzi = await zawodnik2.from("messages").select("body").eq("conversation_id", kId);
  sprawdz(z2Widzi.data?.length === 1 && z2Widzi.data[0].body === "do wszystkich", "inny zawodnik widzi kanał grupy, ale nie cudzą odpowiedź");
  const trWidzi = await trener.from("messages").select("id").eq("conversation_id", kId);
  sprawdz(trWidzi.data?.length === 2, "trener widzi kanał i odpowiedzi zawodników");
  const scWidzi = await motoryczny.from("messages").select("id").eq("conversation_id", kId);
  sprawdz(scWidzi.data?.length === 2, "prowadzący grupę trener motoryczny widzi odpowiedzi");
  const z1z2 = await zawodnik1.rpc("rozmowa_z", { p_user: ids.zawodnik2 });
  sprawdz(!!z1z2.error, "zawodnicy nie piszą do siebie 1:1");
  const z1tr = await zawodnik1.rpc("rozmowa_z", { p_user: ids.trener });
  sprawdz(!z1tr.error && !!z1tr.data, "zawodnik otwiera rozmowę z trenerem");
  await zawodnik1.from("messages").insert({ conversation_id: z1tr.data, sender_id: ids.zawodnik1, body: "prywatnie" });
  const z2Pryw = await zawodnik2.from("messages").select("id").eq("conversation_id", z1tr.data);
  sprawdz((z2Pryw.data ?? []).length === 0, "inny zawodnik nie czyta cudzej rozmowy 1:1");
  const nieprz = await trener.rpc("nieprzeczytane");
  sprawdz((nieprz.data ?? []).length >= 2, "trener ma nieprzeczytane wiadomości");

  const kom = await trener.from("announcements").insert({ author_id: ids.trener, title: "Test", body: "Treść" }).select("id").single();
  await trener.from("announcement_recipients").insert({ announcement_id: kom.data?.id, athlete_id: ids.zawodnik1 });
  const z1Kom = await zawodnik1.from("announcements").select("id");
  const z2Kom = await zawodnik2.from("announcements").select("id");
  sprawdz(z1Kom.data?.length === 1 && (z2Kom.data ?? []).length === 0, "komunikat widzi tylko odbiorca");
  const z1Czyt = await zawodnik1.from("announcement_recipients").update({ read_at: new Date().toISOString() }).eq("announcement_id", kom.data?.id).select("read_at");
  sprawdz(!!z1Czyt.data?.[0]?.read_at, "zawodnik oznacza komunikat jako przeczytany");
  const z1KomDod = await zawodnik1.from("announcements").insert({ author_id: ids.zawodnik1, title: "x", body: "y" });
  sprawdz(!!z1KomDod.error, "zawodnik nie wysyła komunikatów");

  const plikZ1 = await zawodnik1
    .from("athlete_files")
    .insert({ athlete_id: ids.zawodnik1, uploaded_by: ids.zawodnik1, title: "Morfologia", storage_path: `${ids.zawodnik1}/rls-${sufiks}` });
  sprawdz(!plikZ1.error, "zawodnik (ze zgodą) dodaje badanie");
  const plikZ2 = await zawodnik2
    .from("athlete_files")
    .insert({ athlete_id: ids.zawodnik2, uploaded_by: ids.zawodnik2, title: "x", storage_path: `${ids.zawodnik2}/rls-${sufiks}` });
  sprawdz(!!plikZ2.error, "zawodnik bez zgody na dane o zdrowiu nie dodaje badań");
  const scPliki = await motoryczny.from("athlete_files").select("id");
  sprawdz((scPliki.data ?? []).length === 0, "trener motoryczny nie widzi badań");
  const z2Pliki = await zawodnik2.from("athlete_files").select("id");
  sprawdz((z2Pliki.data ?? []).length === 0, "zawodnik nie widzi cudzych badań");
  const trPliki = await trener.from("athlete_files").select("id").eq("athlete_id", ids.zawodnik1);
  sprawdz(trPliki.data?.length === 1, "trener główny widzi badania zawodnika");

  await zawodnik1.from("push_subscriptions").insert({ user_id: ids.zawodnik1, endpoint: `https://example.com/rls-${sufiks}`, p256dh: "x", auth: "y" });
  const z2Push = await zawodnik2.from("push_subscriptions").select("id");
  sprawdz((z2Push.data ?? []).length === 0, "subskrypcje push widzi tylko właściciel");
  const z1Vapid = await zawodnik1.rpc("klucze_vapid");
  sprawdz(!!z1Vapid.error, "klucze push są niedostępne dla użytkowników");
  await admin.from("chat_groups").delete().eq("id", grId);

  // --- Etap 5: płatności
  const pak = await trener.from("offer_items").insert({ kind: "pakiet", name: `RLS ${sufiks}`, price: 300 }).select("id").single();
  sprawdz(!pak.error, "trener główny dodaje pakiet do oferty");
  const z1Of = await zawodnik1.from("offer_items").select("id").eq("id", pak.data?.id);
  sprawdz(z1Of.data?.length === 1, "zawodnik widzi aktywną ofertę");
  const scOf = await motoryczny.from("offer_items").select("id");
  sprawdz((scOf.data ?? []).length === 0, "trener motoryczny nie widzi oferty ani płatności");
  const z1OfDod = await zawodnik1.from("offer_items").insert({ kind: "dodatek", name: "x", price: 1 });
  sprawdz(!!z1OfDod.error, "zawodnik nie zmienia oferty");
  const nal = await trener.from("charges").insert({ athlete_id: ids.zawodnik1, title: "Test", amount: 300, due_date: "2026-01-01" }).select("id").single();
  sprawdz(!nal.error, "trener główny dodaje należność");
  const z1Nal = await zawodnik1.from("charges").select("id");
  const z2Nal = await zawodnik2.from("charges").select("id");
  sprawdz(z1Nal.data?.length === 1 && (z2Nal.data ?? []).length === 0, "należność widzi tylko jej zawodnik");
  const z1Opl = await zawodnik1.from("charges").update({ status: "oplacona" }).eq("id", nal.data?.id).select("id");
  sprawdz((z1Opl.data ?? []).length === 0, "zawodnik nie oznaczy sam należności jako opłaconej");
  const zal = await zawodnik1.rpc("zaleglosc", { p_athlete: ids.zawodnik1 });
  sprawdz(Number(zal.data?.[0]?.kwota) === 300, "zawodnik widzi swoją zaległość");
  const zalObcy = await zawodnik2.rpc("zaleglosc", { p_athlete: ids.zawodnik1 });
  sprawdz(Number(zalObcy.data?.[0]?.kwota ?? 0) === 0, "zawodnik nie sprawdzi cudzej zaległości");
  await trener.from("athlete_billing").upsert({ athlete_id: ids.zawodnik1, package_id: pak.data?.id, monthly_price: 250 });
  await zawodnik1.from("athlete_billing").update({ monthly_price: 1, invoice: { nip: "1234567890" } }).eq("athlete_id", ids.zawodnik1);
  const plan = await admin.from("athlete_billing").select("monthly_price, invoice").eq("athlete_id", ids.zawodnik1).single();
  sprawdz(Number(plan.data?.monthly_price) === 250 && plan.data?.invoice?.nip === "1234567890", "zawodnik zmienia tylko dane do faktury, nie cenę");
  const pros = await zawodnik1.from("orders").insert({ athlete_id: ids.zawodnik1, kind: "zamowienie", item_name: "x", status: "zaakceptowane" });
  sprawdz(!!pros.error, "zawodnik nie zatwierdza sam swoich zamówień");
  const sek = await zawodnik1.rpc("sekret_aplikacji", { p_nazwa: "stripe_secret_key" });
  sprawdz(!!sek.error, "klucze Stripe są niedostępne dla użytkowników");
  await admin.from("charges").delete().eq("athlete_id", ids.zawodnik1);
  await admin.from("athlete_billing").delete().eq("athlete_id", ids.zawodnik1);
  await admin.from("offer_items").delete().eq("id", pak.data?.id);

  // --- Moduł „Trening siłowy”
  const cw = await motoryczny.from("exercises").insert({ name: `RLS przysiad ${sufiks}`, video_url: "https://www.youtube.com/watch?v=aaaaaaaaaaa", created_by: ids.motoryczny }).select("id").single();
  sprawdz(!cw.error, "trener motoryczny dodaje ćwiczenie");
  const cwDubel = await trener.from("exercises").insert({ name: `rls  PRZYSIAD ${sufiks}`, created_by: ids.trener });
  sprawdz(!!cwDubel.error, "to samo ćwiczenie nie powstanie drugi raz");
  const z1CwDod = await zawodnik1.from("exercises").insert({ name: `RLS x ${sufiks}`, created_by: ids.zawodnik1 });
  sprawdz(!!z1CwDod.error, "zawodnik nie dodaje ćwiczeń");
  const scArch = await motoryczny.from("exercises").update({ archived_at: new Date().toISOString() }).eq("id", cw.data?.id).select("id");
  sprawdz(scArch.data?.length === 1, "trener motoryczny archiwizuje ćwiczenie");
  const film = await motoryczny.from("exercises").update({ animation_path: `${cw.data?.id}/a.mp4` }).eq("id", cw.data?.id).select("id");
  sprawdz(film.data?.length === 1, "trener motoryczny podpina film 3D");
  const filmObcy = await motoryczny.from("exercises").update({ animation_path: `${ids.trener}/a.mp4` }).eq("id", cw.data?.id);
  sprawdz(!!filmObcy.error, "film musi leżeć w folderze swojego ćwiczenia");
  const filmWprost = await zawodnik1.storage.from("cwiczenia").upload(`${cw.data?.id}/x.mp4`, new Blob(["x"], { type: "video/mp4" }));
  sprawdz(!!filmWprost.error, "zawodnik nie wgrywa filmów do magazynu");
  const prog = await motoryczny.from("programs").insert({ athlete_id: ids.zawodnik1, name: `RLS ${sufiks}`, coach_id: ids.motoryczny }).select("id").single();
  sprawdz(!prog.error, "trener motoryczny tworzy program przypisanemu zawodnikowi");
  const progObcy = await motoryczny.from("programs").insert({ athlete_id: ids.zawodnik2, name: "x", coach_id: ids.motoryczny });
  sprawdz(!!progObcy.error, "trener motoryczny nie tworzy programu nieprzypisanemu");
  const ses = await motoryczny.from("program_sessions").insert({ program_id: prog.data?.id, label: "A" }).select("id").single();
  const poz = await motoryczny.from("session_exercises").insert({ session_id: ses.data?.id, exercise_id: cw.data?.id, sets: 3, reps_min: 8, reps_max: 10 }).select("id").single();
  sprawdz(!ses.error && !poz.error, "trener motoryczny układa sesję");
  const z1Szkic = await zawodnik1.from("programs").select("id");
  const z1CwSzkic = await zawodnik1.from("exercises").select("id");
  sprawdz((z1Szkic.data ?? []).length === 0 && (z1CwSzkic.data ?? []).length === 0, "zawodnik nie widzi szkicu programu ani biblioteki");
  await motoryczny.from("programs").update({ status: "aktywny", start_date: new Date().toISOString().slice(0, 10) }).eq("id", prog.data?.id);
  const z1Prog = await zawodnik1.from("programs").select("id");
  const z1Cw = await zawodnik1.from("exercises").select("id");
  sprawdz(z1Prog.data?.length === 1 && z1Cw.data?.length === 1, "zawodnik widzi własny program i tylko ćwiczenia z niego");
  const z1CwZm = await zawodnik1.from("exercises").update({ technique: "x" }).eq("id", cw.data?.id).select("id");
  sprawdz((z1CwZm.data ?? []).length === 0, "zawodnik nie zmienia ćwiczenia");
  const z2Prog = await zawodnik2.from("programs").select("id");
  const z2Cw = await zawodnik2.from("exercises").select("id");
  sprawdz((z2Prog.data ?? []).length === 0 && (z2Cw.data ?? []).length === 0, "inny zawodnik nie widzi cudzego programu");
  // Etap 2: zapis całego programu, maksima i sesje w kalendarzu
  const dzisT = new Date().toISOString().slice(0, 10);
  const calosc = (athlete_id, plan = []) => ({ athlete_id, name: `RLS cykl ${sufiks}`, cycle_weeks: 2, status: athlete_id ? "aktywny" : "szkic", start_date: athlete_id ? dzisT : null, plan, sesje: [{ label: "A", minutes: 60, tss: 40, weekday: 1, pozycje: [{ exercise_id: cw.data?.id, sets: 3, reps_min: 5, reps_max: 5, unit: "reps", per_side: false, load_unit: "procent", cele: [{ week_no: 1, target_pct: 80 }] }] }] });
  const plan1 = [{ sesja: 0, tydzien: 1, day: dzisT, name: "RLS A", description: null, exercises: [], duration_secs: 3600, tss_est: 40 }];
  const cykl = await motoryczny.rpc("zapisz_program", { p: calosc(ids.zawodnik1, plan1) });
  const wKal = await zawodnik1.from("plan_items").select("id, program_week, motor").not("program_session_id", "is", null);
  sprawdz(!cykl.error && wKal.data?.length === 1 && wKal.data[0].motor === true, "trener motoryczny zapisuje cykl, a sesja jest w planie zawodnika");
  const cyklObcy = await motoryczny.rpc("zapisz_program", { p: calosc(ids.zawodnik2, plan1) });
  const cyklZ1 = await zawodnik1.rpc("zapisz_program", { p: calosc(ids.zawodnik1) });
  sprawdz(!!cyklObcy.error && !!cyklZ1.error, "nikt nie zapisze programu nieprzypisanemu ani sam sobie");
  const mks = await motoryczny.from("exercise_maxes").insert({ athlete_id: ids.zawodnik1, exercise_id: cw.data?.id, max_kg: 100, created_by: ids.motoryczny });
  const mksObcy = await motoryczny.from("exercise_maxes").insert({ athlete_id: ids.zawodnik2, exercise_id: cw.data?.id, max_kg: 100, created_by: ids.motoryczny });
  const mksZ1 = await zawodnik1.from("exercise_maxes").insert({ athlete_id: ids.zawodnik1, exercise_id: cw.data?.id, max_kg: 200, day: "2020-01-01", created_by: ids.zawodnik1 });
  sprawdz(!mks.error && !!mksObcy.error && !!mksZ1.error, "maksimum wpisuje tylko trener, tylko przypisanemu");
  const mksWid = [(await zawodnik1.from("exercise_maxes").select("id")).data?.length, (await zawodnik2.from("exercise_maxes").select("id")).data?.length];
  sprawdz(mksWid[0] === 1 && mksWid[1] === 0, "zawodnik widzi tylko własne maksima");
  await admin.from("plan_items").delete().eq("athlete_id", ids.zawodnik1).not("program_session_id", "is", null);
  await admin.from("programs").delete().eq("id", cykl.data);
  await admin.from("exercise_maxes").delete().eq("athlete_id", ids.zawodnik1);

  // Etap 5: ocena wymaga zgody w wersji 2 (mówi o trenerze motorycznym); samo wykonanie nie
  const wpisStara = await zawodnik1.from("workout_logs").insert({ athlete_id: ids.zawodnik1, program_session_id: ses.data?.id, week_no: 1, rpe: 8 });
  sprawdz(!!wpisStara.error, "ze starą zgodą zdrowotną nie da się zapisać oceny");
  await zawodnik1.from("consents").insert({ user_id: ids.zawodnik1, type: "health_data", granted: true, document_version: "2" });
  const wpis = await zawodnik1.from("workout_logs").insert({ athlete_id: ids.zawodnik1, program_session_id: ses.data?.id, week_no: 1, feeling: 7, rpe: 8 }).select("id").single();
  const seria = await zawodnik1.from("set_logs").insert({ workout_log_id: wpis.data?.id, session_exercise_id: poz.data?.id, set_no: 1, reps: 10, load_kg: 40 });
  sprawdz(!wpis.error && !seria.error, "zawodnik zapisuje wykonanie");
  const scWpis = await motoryczny.from("workout_logs").select("rpe");
  const scWpisZm = await motoryczny.from("workout_logs").update({ rpe: 1 }).eq("id", wpis.data?.id).select("id");
  sprawdz(scWpis.data?.length === 1 && (scWpisZm.data ?? []).length === 0, "trener motoryczny czyta wykonanie, ale go nie zmienia");
  const z2Wpis = await zawodnik2.from("workout_logs").select("id");
  sprawdz((z2Wpis.data ?? []).length === 0, "inny zawodnik nie widzi cudzego wykonania");
  const uwagaZ1 = await zawodnik1.from("workout_logs").update({ athlete_note: "RLS uwaga", note_at: "2020-01-01" }).eq("id", wpis.data?.id).select("note_at").single();
  sprawdz(!uwagaZ1.error && uwagaZ1.data?.note_at?.slice(0, 4) !== "2020", "datę uwagi ustawia baza, nie zawodnik");
  const odp = (kto, author_id) => kto.from("log_comments").insert({ workout_log_id: wpis.data?.id, author_id, body: "RLS odpowiedź" });
  const odpMot = await odp(motoryczny, ids.motoryczny);
  const odpPodszyta = await odp(motoryczny, ids.trener);
  const odpObca = await odp(zawodnik2, ids.zawodnik2);
  sprawdz(!odpMot.error && !!odpPodszyta.error && !!odpObca.error, "pod treningiem odpowiada tylko trener tego zawodnika i pod własnym nazwiskiem");
  const rozmowa = [(await zawodnik1.from("log_comments").select("id")).data?.length, (await zawodnik2.from("log_comments").select("id")).data?.length];
  sprawdz(rozmowa[0] === 1 && rozmowa[1] === 0, "rozmowę widzi zawodnik, a inny zawodnik nie");
  const znak = (kto, user_id) => kto.from("log_reads").upsert({ workout_log_id: wpis.data?.id, user_id, read_at: new Date().toISOString() });
  const znakMot = await znak(motoryczny, ids.motoryczny);
  const znakCudzy = await znak(motoryczny, ids.zawodnik1);
  const znakObcy = await znak(zawodnik2, ids.zawodnik2);
  const znakiZ1 = await zawodnik1.from("log_reads").select("user_id");
  sprawdz(!znakMot.error && !!znakCudzy.error && !!znakObcy.error && (znakiZ1.data ?? []).length === 0, "„przeczytane” każdy zapisuje i widzi tylko u siebie");
  const trUsun = await trener.from("exercises").delete().eq("id", cw.data?.id);
  sprawdz(!!trUsun.error, "użytego ćwiczenia nie da się usunąć");
  await admin.from("workout_logs").delete().eq("athlete_id", ids.zawodnik1);
  await admin.from("programs").delete().eq("athlete_id", ids.zawodnik1);
  await admin.from("exercises").delete().like("name", `%${sufiks}`);

  // --- Anonim
  const anon = createClient(url, anonKey, { auth: { persistSession: false } });
  const anProfile = await anon.from("profiles").select("id");
  sprawdz((anProfile.data ?? []).length === 0, "niezalogowany nie widzi profili");
} catch (e) {
  bledy++;
  console.error("Błąd testu:", e.message);
} finally {
  for (const id of Object.values(ids)) await admin.auth.admin.deleteUser(id);
  await admin.from("invitations").delete().like("email", `rls-%-${sufiks}@example.com`);
  console.log("Usunięto konta testowe.");
}

console.log(bledy === 0 ? "\nWSZYSTKO OK" : `\nBŁĘDY: ${bledy}`);
process.exit(bledy === 0 ? 0 : 1);
