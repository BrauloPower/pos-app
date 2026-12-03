// Jednorazowe założenie konta trenera głównego.
// Użycie: npm run bootstrap:trener -- twoj@email.pl
import { createClient } from "@supabase/supabase-js";

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Podaj e-mail: npm run bootstrap:trener -- twoj@email.pl");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
if (!url || !key) {
  console.error("Brak NEXT_PUBLIC_SUPABASE_URL lub SUPABASE_SERVICE_ROLE_KEY w .env.local");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: trenerzy } = await admin.from("profiles").select("email").eq("role", "head_coach");
if (trenerzy?.length) {
  console.log("Trener główny już istnieje:", trenerzy.map((t) => t.email).join(", "));
  console.log("Kolejne osoby zapraszaj z panelu (Zawodnicy › Zaproś).");
  process.exit(0);
}

const { error: bladZaproszenia } = await admin.from("invitations").insert({ email, role: "head_coach" });
if (bladZaproszenia) {
  console.error("Nie udało się zapisać zaproszenia:", bladZaproszenia.message);
  process.exit(1);
}

const { error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${site}/auth/confirm` });
if (error) {
  await admin.from("invitations").update({ status: "revoked" }).eq("email", email).eq("status", "pending");
  console.error("Nie udało się wysłać zaproszenia:", error.message);
  process.exit(1);
}

console.log(`Wysłano zaproszenie na ${email}. Otwórz e-mail i kliknij „Dołącz”.`);
