"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { adresAplikacji } from "@/lib/site";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NA_RAZ = 40;

export type WynikZaproszenia = { email: string; ok: boolean; info: string };
export type StanZaproszen = { blad?: string; wyniki?: WynikZaproszenia[] };

/** Trener główny zaprasza zawodników albo trenera motorycznego (lista e-maili). */
export async function zapros(_: StanZaproszen, fd: FormData): Promise<StanZaproszen> {
  const trener = await requireRole("head_coach");
  const rola = String(fd.get("rola"));
  if (rola !== "athlete" && rola !== "sc_coach") return { blad: "Nieznana rola." };

  const adresy = Array.from(
    new Set(
      String(fd.get("emaile") ?? "")
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    )
  );
  if (adresy.length === 0) return { blad: "Wpisz co najmniej jeden adres e-mail." };
  if (adresy.length > MAX_NA_RAZ) return { blad: `Maksymalnie ${MAX_NA_RAZ} adresów naraz.` };

  const zawodnicyDlaMotorycznego = rola === "sc_coach" ? fd.getAll("athlete_ids").map(String) : [];

  const supabase = await createClient();
  const admin = createAdminClient();
  const adres = await adresAplikacji();
  const wyniki: WynikZaproszenia[] = [];

  for (const email of adresy) {
    if (!EMAIL.test(email)) {
      wyniki.push({ email, ok: false, info: "niepoprawny adres" });
      continue;
    }

    const { data: istniejacy } = await supabase.from("profiles").select("id").eq("email", email).maybeSingle();
    if (istniejacy) {
      wyniki.push({ email, ok: false, info: "ma już konto" });
      continue;
    }

    // Zaproszenie zapisywane przez sesję trenera (RLS: tylko trener główny).
    const { data: zaproszenie, error: bladZapisu } = await supabase
      .from("invitations")
      .insert({ email, role: rola, athlete_ids: zawodnicyDlaMotorycznego, invited_by: trener.id })
      .select("id")
      .single();
    if (bladZapisu || !zaproszenie) {
      wyniki.push({ email, ok: false, info: "zaproszenie już czeka" });
      continue;
    }

    const { error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${adres}/auth/dolacz` });
    if (error) {
      await supabase.from("invitations").update({ status: "revoked" }).eq("id", zaproszenie.id);
      const limit = error.status === 429 || /rate limit/i.test(error.message);
      wyniki.push({
        email,
        ok: false,
        info: limit ? "limit e-maili Supabase – spróbuj za godzinę lub podłącz SMTP" : "nie udało się wysłać e-maila",
      });
      continue;
    }
    wyniki.push({ email, ok: true, info: "wysłano zaproszenie" });
  }

  revalidatePath("/trener/zawodnicy");
  revalidatePath("/trener");
  return { wyniki };
}

/** Ponowna wysyłka dla kogoś, kto jeszcze się nie zalogował – link logowania na e-mail. */
export async function wyslijPonownie(fd: FormData): Promise<void> {
  await requireRole("head_coach");
  const userId = String(fd.get("user_id"));
  const supabase = await createClient();
  const { data: p } = await supabase.from("profiles").select("email, onboarded_at").eq("id", userId).maybeSingle();
  if (!p || p.onboarded_at) redirect("/trener/zawodnicy?blad=" + encodeURIComponent("Ta osoba ma już aktywne konto."));

  // Osobny klient bez ciasteczek, żeby nie naruszyć sesji trenera.
  const anon = createAnonClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await anon.auth.signInWithOtp({
    email: p!.email,
    options: { shouldCreateUser: false, emailRedirectTo: `${await adresAplikacji()}/auth/dolacz` },
  });
  if (error) {
    const tekst = /rate|seconds|limit/i.test(error.message)
      ? "Link był wysłany przed chwilą – spróbuj ponownie za minutę."
      : `Nie udało się wysłać linku: ${error.message}`;
    redirect("/trener/zawodnicy?blad=" + encodeURIComponent(tekst));
  }
  redirect("/trener/zawodnicy?wyslano=" + encodeURIComponent(p!.email));
}

/** Ustawia listę zawodników przypisanych do trenera motorycznego. */
export async function przypiszZawodnikow(fd: FormData): Promise<void> {
  const trener = await requireRole("head_coach");
  const scId = String(fd.get("sc_coach_id"));
  const wybrani = new Set(fd.getAll("athlete_ids").map(String));
  const supabase = await createClient();

  const { data: obecne } = await supabase.from("sc_assignments").select("athlete_id").eq("sc_coach_id", scId);
  const obecni = new Set(((obecne ?? []) as { athlete_id: string }[]).map((o) => o.athlete_id));

  const doUsuniecia = [...obecni].filter((id) => !wybrani.has(id));
  const doDodania = [...wybrani].filter((id) => !obecni.has(id));

  if (doUsuniecia.length) {
    await supabase.from("sc_assignments").delete().eq("sc_coach_id", scId).in("athlete_id", doUsuniecia);
  }
  if (doDodania.length) {
    await supabase
      .from("sc_assignments")
      .insert(doDodania.map((athlete_id) => ({ sc_coach_id: scId, athlete_id, assigned_by: trener.id })));
  }
  revalidatePath("/trener/zawodnicy");
}

/** Wyłącza / włącza konto (zablokowane logowanie + brak dostępu w RLS). */
export async function ustawAktywnosc(fd: FormData): Promise<void> {
  const trener = await requireRole("head_coach");
  const userId = String(fd.get("user_id"));
  const aktywny = fd.get("aktywny") === "true";
  if (userId === trener.id) return;

  const admin = createAdminClient();
  await admin.from("profiles").update({ is_active: aktywny }).eq("id", userId);
  await admin.auth.admin.updateUserById(userId, { ban_duration: aktywny ? "none" : "876000h" });
  revalidatePath("/trener/zawodnicy");
  revalidatePath(`/trener/zawodnicy/${userId}`);
}

/** Usuwa konto osoby, która nie dokończyła zaproszenia (np. zły link) – można ją potem zaprosić od nowa. */
export async function usunNieaktywowanego(fd: FormData): Promise<void> {
  await requireRole("head_coach");
  const userId = String(fd.get("user_id"));
  const supabase = await createClient();
  const { data: p } = await supabase.from("profiles").select("email, role, onboarded_at").eq("id", userId).maybeSingle();
  if (!p || p.onboarded_at || p.role === "head_coach") {
    redirect("/trener/zawodnicy?blad=" + encodeURIComponent("Można usunąć tylko osobę, która jeszcze nie aktywowała konta."));
  }
  const admin = createAdminClient();
  await admin.from("profiles").delete().eq("id", userId);
  const { error } = await admin.auth.admin.deleteUser(userId);
  await admin.from("invitations").update({ status: "revoked" }).eq("email", p!.email).neq("status", "revoked");
  revalidatePath("/trener/zawodnicy");
  if (error) redirect("/trener/zawodnicy?blad=" + encodeURIComponent(`Nie udało się usunąć konta: ${error.message}`));
  redirect("/trener/zawodnicy?usunieto=" + encodeURIComponent(p!.email));
}
