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
