"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { DaneFirmy, UstawieniaAI } from "@/lib/types";
import { klientAI, kluczAI, opisBledu, SEKRET } from "@/lib/ai/klient";
import { podzielNaFragmenty } from "@/lib/ai/fragmenty";
import { KATEGORIE_PAMIECI, type Tryb, type WiadomoscAI, type WpisPamieci } from "@/lib/ai/typy";
import { DOSTAWCY, modelDomyslny, modelDomyslnyZawodnika, poprawnyDostawca, poprawnyLimit, poprawnyModel, poprawnyRegion, REGION_DOMYSLNY, ustawieniaAI } from "@/lib/ai/ustawienia";
import { getAppSettings } from "@/lib/settings";
import type { ProgiSportow } from "@/lib/plan/progi";
import { progiZawodnika } from "@/lib/plan/progi-serwer";

export type Stan = { ok?: string; blad?: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const odswiez = () => revalidatePath("/trener/agent");

/* -------------------------------- Rozmowa -------------------------------- */

export interface StanRozmowy {
  polaczony: boolean;
  zgoda: boolean; // zgoda wybranego zawodnika na AI (bez zawodnika: true)
  sesja: string | null;
  wiadomosci: WiadomoscAI[];
  progi: ProgiSportow | null;
}

/** Ostatnia rozmowa o zawodniku (albo ogólna) z podanego trybu. */
export async function wczytajRozmowe(zawodnik: string | null, tryb: Tryb): Promise<StanRozmowy> {
  await requireRole("head_coach");
  const id = zawodnik && UUID.test(zawodnik) ? zawodnik : null;
  const supabase = await createClient();
  const ostatniaO = (kto: string | null) => {
    const q = supabase.from("ai_messages").select("session_id").eq("mode", tryb).order("id", { ascending: false }).limit(1);
    return kto ? q.eq("athlete_id", kto) : q.is("athlete_id", null);
  };
  const [ust, zgoda, oZawodniku, progi] = await Promise.all([
    getAppSettings(),
    id ? supabase.rpc("ma_zgode_ai", { p_user: id }) : { data: true },
    ostatniaO(id),
    id && tryb === "trening" ? progiZawodnika(supabase, id) : null,
  ]);
  // Bez zgody trening powstaje bez danych osoby, więc taka rozmowa jest ogólna
  const ostatnia = id && tryb === "trening" && zgoda.data !== true ? await ostatniaO(null) : oZawodniku;
  const sesja = (ostatnia.data?.[0]?.session_id as string | undefined) ?? null;
  const { data } = sesja
    ? await supabase.from("ai_messages").select("id, role, content, extra, created_at").eq("session_id", sesja).order("id", { ascending: false }).limit(60)
    : { data: [] };
  const wiadomosci = ((data ?? []) as WiadomoscAI[]).reverse();
  // Wpisy pamięci mogły się zmienić od czasu rozmowy
  const ids = [...new Set(wiadomosci.flatMap((w) => (w.extra?.pamiec ?? []).map((p) => p.id)))];
  if (ids.length) {
    const { data: teraz } = await supabase.from("ai_memory").select("id, athlete_id, category, content, status, origin, basis, dla_zawodnika").in("id", ids);
    const mapa = new Map(((teraz ?? []) as WpisPamieci[]).map((p) => [p.id, p]));
    for (const w of wiadomosci) if (w.extra?.pamiec) w.extra = { ...w.extra, pamiec: w.extra.pamiec.flatMap((p) => mapa.get(p.id) ?? []) };
  }
  return { polaczony: ustawieniaAI(ust.company.ai).polaczony, zgoda: zgoda.data === true, sesja, wiadomosci, progi };
}

export async function usunRozmowe(sesja: string, asystent = false): Promise<Stan> {
  await requireRole("head_coach");
  const { error } = await (await createClient()).from(asystent ? "asystent_wiadomosci" : "ai_messages").delete().eq("session_id", sesja);
  odswiez();
  return error ? { blad: "Nie udało się usunąć." } : { ok: "Usunięto rozmowę." };
}

/* --------------------------------- Pamięć --------------------------------- */

export async function zapiszWpis(d: { id?: string; athlete_id: string | null; category: string; content: string }): Promise<Stan> {
  await requireRole("head_coach");
  const content = String(d.content ?? "").trim().slice(0, 1500);
  if (!content) return { blad: "Wpisz treść." };
  const category = (KATEGORIE_PAMIECI as readonly string[]).includes(d.category) ? d.category : "Inne";
  const supabase = await createClient();
  const { error } = d.id
    ? await supabase.from("ai_memory").update({ content, category, status: "aktywna" }).eq("id", d.id)
    : await supabase.from("ai_memory").insert({ athlete_id: d.athlete_id && UUID.test(d.athlete_id) ? d.athlete_id : null, category, content });
  odswiez();
  return error ? { blad: "Nie udało się zapisać." } : { ok: "Zapisano." };
}

/** Zatwierdzenie albo odrzucenie wniosku agenta. */
export async function ocenWpis(id: string, zatwierdz: boolean): Promise<Stan> {
  await requireRole("head_coach");
  const { error } = await (await createClient()).from("ai_memory").update({ status: zatwierdz ? "aktywna" : "odrzucona" }).eq("id", id);
  odswiez();
  return error ? { blad: "Nie udało się zapisać." } : { ok: zatwierdz ? "Zapamiętane." : "Odrzucone." };
}

/** Czy asystent może mówić o tym wpisie zawodnikom. */
export async function udostepnijWpis(id: string, tak: boolean): Promise<Stan> {
  await requireRole("head_coach");
  const { error } = await (await createClient()).from("ai_memory").update({ dla_zawodnika: tak === true }).eq("id", id);
  odswiez();
  return error ? { blad: "Nie udało się zapisać." } : { ok: tak ? "Udostępniono." : "Tylko dla Ciebie." };
}

export async function usunWpis(id: string): Promise<Stan> {
  await requireRole("head_coach");
  const { error } = await (await createClient()).from("ai_memory").delete().eq("id", id);
  odswiez();
  return error ? { blad: "Nie udało się usunąć." } : { ok: "Usunięto." };
}

/* ------------------------------- Baza wiedzy ------------------------------- */

const MAKS_ZNAKOW = 2_000_000;

export async function dodajDokument(d: { title: string; source: string; kind: string; tekst: string }): Promise<Stan> {
  await requireRole("head_coach");
  const title = String(d.title ?? "").trim().slice(0, 200);
  const tekst = String(d.tekst ?? "").trim();
  if (!title) return { blad: "Podaj tytuł." };
  if (tekst.length < 50) return { blad: "Dokument nie ma tekstu. Skan bez warstwy tekstowej trzeba najpierw rozpoznać (OCR)." };
  if (tekst.length > MAKS_ZNAKOW) return { blad: "Dokument jest za długi (limit to ok. 800 stron). Podziel go na części." };
  const fragmenty = podzielNaFragmenty(tekst);
  const supabase = await createClient();
  const { data: dok, error } = await supabase
    .from("knowledge_docs")
    .insert({ title, source: String(d.source ?? "").trim().slice(0, 500) || null, kind: d.kind === "trener" ? "trener" : "nauka", chars: tekst.length })
    .select("id")
    .single();
  if (error || !dok) return { blad: "Nie udało się dodać dokumentu." };
  for (let i = 0; i < fragmenty.length; i += 200) {
    const { error: e } = await supabase.from("knowledge_chunks").insert(fragmenty.slice(i, i + 200).map((content, j) => ({ doc_id: dok.id, n: i + j + 1, content })));
    if (e) {
      await supabase.from("knowledge_docs").delete().eq("id", dok.id);
      return { blad: "Nie udało się zapisać treści dokumentu." };
    }
  }
  odswiez();
  return { ok: `Dodano „${title}”. Liczba fragmentów: ${fragmenty.length}.` };
}

export async function zmienDokument(id: string, active: boolean): Promise<Stan> {
  await requireRole("head_coach");
  const { error } = await (await createClient()).from("knowledge_docs").update({ active }).eq("id", id);
  odswiez();
  return error ? { blad: "Nie udało się zapisać." } : { ok: active ? "Agent znowu korzysta z dokumentu." : "Agent nie korzysta z dokumentu." };
}

export async function usunDokument(id: string): Promise<Stan> {
  await requireRole("head_coach");
  const { error } = await (await createClient()).from("knowledge_docs").delete().eq("id", id);
  odswiez();
  return error ? { blad: "Nie udało się usunąć." } : { ok: "Usunięto dokument." };
}

/* -------------------------------- Połączenie ------------------------------- */

async function zapiszUstawieniaAI(zmiana: UstawieniaAI) {
  const admin = createAdminClient();
  const { data } = await admin.from("app_settings").select("company").eq("id", 1).single();
  const firma = (data?.company ?? {}) as DaneFirmy;
  firma.ai = { ...(firma.ai ?? {}), ...zmiana };
  await admin.from("app_settings").update({ company: firma }).eq("id", 1);
}

/** Sprawdza klucz krótkim zapytaniem i dopiero potem zapisuje go w Vault. Klucza nigdzie nie pokazujemy ani nie logujemy. */
export async function polaczAgenta(_: Stan, fd: FormData): Promise<Stan> {
  await requireRole("head_coach");
  const dostawca = fd.get("dostawca");
  if (!poprawnyDostawca(dostawca)) return { blad: "Wybierz dostawcę." };
  const region = poprawnyRegion(fd.get("region")) ? String(fd.get("region")) : REGION_DOMYSLNY;
  const wybrany = fd.get("model");
  const model = poprawnyModel(wybrany, dostawca) ? wybrany : modelDomyslny(dostawca);
  const wybranyZ = fd.get("model_zawodnika");
  const modelZawodnika = poprawnyModel(wybranyZ, dostawca) ? wybranyZ : modelDomyslnyZawodnika(dostawca);
  const nowy = String(fd.get("klucz") ?? "").trim();
  const klucz = nowy || (await kluczAI(dostawca));
  if (!klucz) return { blad: "Wklej klucz API." };
  if (/\s/.test(klucz) || klucz.length < 20) return { blad: "To nie wygląda na klucz API." };
  // Regulamin Anthropic nie pozwala zasilać własnych aplikacji logowaniem z abonamentu Claude
  if (/^sk-ant-(oat|ort)/.test(klucz)) return { blad: "To token logowania z abonamentu Claude. Potrzebny jest klucz API z Claude Console › API keys." };
  if (/^sk-ant-admin/.test(klucz)) return { blad: "To klucz administratora. Potrzebny jest zwykły klucz API z Claude Console › API keys." };
  try {
    const klient = klientAI(dostawca, klucz, region);
    await Promise.all([...new Set([model, modelZawodnika])].map((m) => klient.messages.create({ model: m, max_tokens: 1000, output_config: { effort: "low" }, messages: [{ role: "user", content: "Odpowiedz jednym słowem: OK" }] })));
  } catch (e) {
    return { blad: opisBledu(e, dostawca) };
  }
  if (nowy) {
    const { error } = await createAdminClient().rpc("ustaw_sekret_aplikacji", { p_nazwa: SEKRET[dostawca], p_wartosc: nowy });
    if (error) return { blad: "Połączenie działa, ale nie udało się zapisać klucza." };
  }
  await zapiszUstawieniaAI({ polaczony: true, dostawca, region, model, model_zawodnika: modelZawodnika, limit_zawodnika: poprawnyLimit(fd.get("limit_zawodnika")) });
  revalidatePath("/", "layout");
  return { ok: "Połączono. Agent jest gotowy." };
}

export async function rozlaczAgenta(): Promise<Stan> {
  await requireRole("head_coach");
  const admin = createAdminClient();
  await Promise.all(DOSTAWCY.map((d) => admin.rpc("ustaw_sekret_aplikacji", { p_nazwa: SEKRET[d.kod], p_wartosc: "" })));
  await zapiszUstawieniaAI({ polaczony: false });
  revalidatePath("/", "layout");
  return { ok: "Odłączono. Klucz usunięty z aplikacji." };
}
