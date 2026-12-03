// Wpisuje CRON_SECRET z .env.local do Supabase Vault i sprawdza, czy aplikacja online go przyjmuje.
// Użycie: npm run cron:sekret -- https://pos-app-one-omega.vercel.app
import { createClient } from "@supabase/supabase-js";

const sekret = (process.env.CRON_SECRET ?? "").trim();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const klucz = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adres = (process.argv[2] ?? "https://pos-app-one-omega.vercel.app").replace(/\/$/, "");

if (!sekret || !url || !klucz) {
  console.error("Brak CRON_SECRET, NEXT_PUBLIC_SUPABASE_URL albo SUPABASE_SERVICE_ROLE_KEY w .env.local");
  process.exit(1);
}

const admin = createClient(url, klucz, { auth: { persistSession: false } });
const { error } = await admin.rpc("ustaw_sekret_cron", { p_sekret: sekret });
if (error) {
  console.error("Nie udało się zapisać sekretu w Supabase:", error.message);
  process.exit(1);
}
console.log("✓ Sekret zapisany w Supabase Vault (cron_secret).");

console.log(`Sprawdzam ${adres}/api/cron/sync … (może potrwać do minuty)`);
const odp = await fetch(`${adres}/api/cron/sync`, { headers: { Authorization: `Bearer ${sekret}` } });
if (odp.status === 401) {
  console.error("✗ Aplikacja online odrzuca sekret. Jeśli w Vercelu jest zmienna CRON_SECRET, usuń ją albo ustaw tę samą wartość co w .env.local,");
  console.error("  a potem Deployments › Redeploy. Bez tej zmiennej aplikacja sprawdza sekret w Supabase Vault.");
  process.exit(1);
}
const wynik = await odp.json().catch(() => null);
console.log(odp.ok ? "✓ Synchronizacja z harmonogramu działa:" : `✗ Błąd ${odp.status}:`, wynik);
