import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { jestOcena, skrotOceny, type OcenaSesji } from "@/lib/silownia/ocena";
import { wykonaniaSilowe } from "@/lib/silownia/wyniki-serwer";
import { dataPL, dodajDni, dzisiaj, krotkiDzien, poniedzialek } from "@/lib/daty";
import { czas, czasGodz, rodzajSportu } from "@/lib/format-sport";
import { ocenaZ } from "@/lib/ocena";
import { NAZWA_ZALECENIA } from "@/lib/plan/analiza";
import { analizaZawodnika } from "@/lib/plan/analiza-serwer";
import { kadencjaTekst, parsujKroki, type Element } from "@/lib/plan/kroki";
import type { ProgiSportow } from "@/lib/plan/progi";
import { progiZawodnika } from "@/lib/plan/progi-serwer";
import { procentyStref, strefyTreningu, sumaStref } from "@/lib/plan/strefy-czas";
import { usuwanieNazwisk, type Osoba } from "./imiona";
import type { WpisPamieci } from "./typy";

// Zbiera dla agenta liczby i notatki o zawodniku. Bez nazwisk, e-maili i fazy cyklu.

const n = (x: unknown) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? null : Number(x));
const z = (x: number | null | undefined, dec = 0) => (x === null || x === undefined ? "–" : x.toFixed(dec).replace(".", ","));
const dzien = (d: string) => `${d} (${krotkiDzien(d)})`;
const jednaLinia = (t: unknown, max = 400) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const strefyTekst = (sek: number[]) => procentyStref(sek).map((p, i) => `Z${i + 1} ${Math.round(p)}%`).join(" ");

export const KOLUMNY_PAMIECI = "id, athlete_id, category, content, status, origin, basis, dla_zawodnika";

export async function osobyDoUkrycia(supabase: SupabaseClient, athleteId: string | null): Promise<(t: string) => string> {
  const { data } = await supabase.from("profiles").select("id, first_name, last_name, role").in("role", ["athlete", "sc_coach"]);
  const osoby = (data ?? []) as (Osoba & { id: string })[];
  return usuwanieNazwisk(osoby.find((o) => o.id === athleteId) ?? null, osoby.filter((o) => o.id !== athleteId));
}

export function krokiSkrotem(steps: unknown): string {
  const krok = (k: Extract<Element, { typ: "krok" }>) =>
    `${k.czas ? czas(k.czas) : `${k.dystans} m`}${k.cel ? ` ${k.cel.od}-${k.cel.do}% ${k.cel.rodzaj}` : ""}${k.kadencja ? ` kad. ${kadencjaTekst(k.kadencja)}` : ""}`;
  return parsujKroki(steps).map((e) => (e.typ === "blok" ? `${e.powtorzenia}×(${e.kroki.map(krok).join(" + ")})` : krok(e))).join(", ");
}

export const KOLUMNY_TRENINGU =
  "id, day, sport, name, moving_time, distance, training_load, realization_pct, intervals_ok_pct, rpe, feel, avg_hr, np_watts, avg_watts, decoupling, description, power_zone_times, hr_zone_times, activity_feedback(feel, fatigue, comment)";

export function wierszTreningu(a: Record<string, unknown>): string {
  const o = ocenaZ(a);
  const s = strefyTreningu(a as never);
  const real = n(a.intervals_ok_pct) ?? n(a.realization_pct);
  const cz = [
    dzien(a.day as string),
    `${a.sport ?? "trening bez danych (Strava)"}: ${jednaLinia(a.name, 80) || "bez nazwy"}`,
    a.moving_time ? czas(n(a.moving_time)) : null,
    n(a.training_load) !== null ? `TSS ${z(n(a.training_load))}` : null,
    real !== null ? `realizacja ${z(real)}%` : null,
    n(a.np_watts) ? `NP ${z(n(a.np_watts))} W` : null,
    n(a.avg_hr) ? `śr. tętno ${z(n(a.avg_hr))}` : null,
    n(a.decoupling) !== null && rodzajSportu(a.sport as string) !== "silownia" ? `dryf ${z(n(a.decoupling), 1)}%` : null,
    s ? strefyTekst(s.sekundy) : null,
    n(a.rpe) !== null ? `RPE ${z(n(a.rpe))}/10` : null,
    o?.feel ? `samopoczucie ${o.feel}/10` : null,
    o?.fatigue ? `zmęczenie po ${o.fatigue}/10` : null,
    o?.comment ? `komentarz: „${jednaLinia(o.comment)}”` : null,
    !o?.comment && a.description ? `opis: „${jednaLinia(a.description, 250)}”` : null,
  ];
  return `- ${cz.filter(Boolean).join(" | ")}`;
}

export function pamiecTekst(lista: WpisPamieci[]): string {
  return lista.map((m) => `- [${m.id.slice(0, 8)}] ${m.category}: ${m.content}${m.basis ? ` (podstawa: ${m.basis})` : ""}${m.status === "propozycja" ? " — NIEZATWIERDZONE przez trenera" : ""}`).join("\n");
}

function wiek(ur: string | null, dzis: string): number | null {
  if (!ur) return null;
  const l = Number(dzis.slice(0, 4)) - Number(ur.slice(0, 4)) - (dzis.slice(5) < ur.slice(5) ? 1 : 0);
  return l > 5 && l < 100 ? l : null;
}

const PREDKOSC = (mps: number, na: number) => {
  const s = Math.round(na / mps);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function progiTekst(p: ProgiSportow): string {
  const w = [
    p.rower && `rower: FTP ${z(p.rower.ftp)} W, tętno progowe ${z(p.rower.lthr)}`,
    p.bieg && `bieg: tempo progowe ${p.bieg.tempo ? `${PREDKOSC(p.bieg.tempo, 1000)} min/km` : "–"}, tętno progowe ${z(p.bieg.lthr)}`,
    p.plywanie && `pływanie: tempo progowe ${p.plywanie.tempo ? `${PREDKOSC(p.plywanie.tempo, 100)} min/100 m` : "–"}, tętno progowe ${z(p.plywanie.lthr)}`,
  ];
  return w.filter(Boolean).join("; ") || "brak progów";
}

export interface KontekstZawodnika {
  tekst: string;
  progi: ProgiSportow;
}

/** Pełny obraz zawodnika. Wywołuj dopiero po sprawdzeniu zgody na AI. */
export async function kontekstZawodnika(supabase: SupabaseClient, id: string, dzis = dzisiaj()): Promise<KontekstZawodnika> {
  const pon = poniedzialek(dzis);
  const od6 = dodajDni(pon, -42);
  const [profil, progi, { analiza, porownanie }, akt, plan, planIcu, well, notatki, zawody, pliki, pamiec, pytania, komentarze, silownia] = await Promise.all([
    supabase.from("athlete_profiles").select("sports, birth_date, sex, goals").eq("athlete_id", id).maybeSingle(),
    progiZawodnika(supabase, id),
    analizaZawodnika(supabase, id, dzis),
    supabase.from("activities").select(KOLUMNY_TRENINGU).eq("athlete_id", id).gte("day", od6).lte("day", dzis).order("day"),
    supabase.from("plan_items").select("id, day, sport, name, steps, duration_secs, tss_est").eq("athlete_id", id).gte("day", dodajDni(pon, -7)).lte("day", dodajDni(pon, 13)).order("day"),
    supabase.from("planned_workouts").select("day, sport, name, moving_time, training_load").eq("athlete_id", id).is("external_id", null).gte("day", dodajDni(pon, -7)).lte("day", dodajDni(pon, 13)).order("day"),
    supabase.from("wellness").select("day, hrv, resting_hr, sleep_secs, sleep_score, fatigue, soreness, stress, mood, weight, ctl, atl, comments").eq("athlete_id", id).gte("day", dodajDni(dzis, -21)).lte("day", dzis).order("day"),
    supabase.from("weekly_notes").select("week_start, wellbeing, wellbeing_text, realization_text, next_week_tags, next_week_text").eq("athlete_id", id).order("week_start", { ascending: false }).limit(4),
    supabase.from("races").select("name, day, sport, distance, priority, goal").eq("athlete_id", id).gte("day", dzis).order("day").limit(8),
    supabase.from("athlete_files").select("category, title, test_date, metrics, note").eq("athlete_id", id).order("test_date", { ascending: false }).limit(10),
    supabase.from("ai_memory").select(KOLUMNY_PAMIECI).eq("athlete_id", id).in("status", ["aktywna", "propozycja"]).order("created_at").limit(150),
    supabase.from("asystent_wiadomosci").select("created_at, content").eq("athlete_id", id).eq("role", "user").gte("created_at", `${dodajDni(dzis, -30)}T00:00:00Z`).order("id", { ascending: false }).limit(15),
    supabase.from("plan_comments").select("day, content").eq("athlete_id", id).gte("day", dodajDni(dzis, -28)).lte("day", dodajDni(dzis, 28)).order("day").limit(60),
    wykonaniaSilowe(supabase, { zawodnik: id, od: dodajDni(pon, -7), do: dodajDni(pon, 13), zSeriami: true }),
  ]);

  const p = profil.data as { sports?: string[]; birth_date?: string | null; sex?: string | null; goals?: string | null } | null;
  const treningi = (akt.data ?? []) as Record<string, unknown>[];
  const tygodnie = Array.from({ length: 7 }, (_, i) => dodajDni(od6, i * 7)).map((t) => {
    const zT = treningi.filter((a) => (a.day as string) >= t && (a.day as string) <= dodajDni(t, 6));
    const s = sumaStref(zT as never[]);
    const suma = (k: string) => zT.reduce((x, a) => x + (n(a[k]) ?? 0), 0);
    const real = zT.map((a) => n(a.intervals_ok_pct) ?? n(a.realization_pct)).filter((x): x is number => x !== null);
    return `- tydzień od ${t}${t === pon ? " (bieżący, niepełny)" : ""}: ${zT.length} treningów, ${czasGodz(suma("moving_time"))}, TSS z treningów z danymi ${z(suma("training_load"))}, ${strefyTekst(s.sekundy)}${real.length ? `, śr. realizacja ${z(real.reduce((a, b) => a + b, 0) / real.length)}%` : ""}${s.bezDanych ? `, ${s.bezDanych} bez danych o strefach` : ""}`;
  });
  const ocenaSilowni = (o?: OcenaSesji) => (jestOcena(o) ? ` (${[skrotOceny(o), o.uwaga ? `uwaga: „${jednaLinia(o.uwaga, 300)}”` : ""].filter(Boolean).join(", ")})` : "");
  const silowy = (idPlanu: string) => {
    const s = silownia.get(idPlanu);
    return s ? ` — ZROBIONY, serie ${s.serie}${s.zPlanu ? ` z ${s.zPlanu}` : ""}${ocenaSilowni(s.uwagi?.ocena)}` : "";
  };
  const planWiersze = [
    ...((plan.data ?? []) as Record<string, unknown>[]).map((x) => ({ d: x.day as string, t: `${x.sport}: ${jednaLinia(x.name, 80)}, ${czas(n(x.duration_secs))}, TSS ${z(n(x.tss_est))}${krokiSkrotem(x.steps) ? ` | ${krokiSkrotem(x.steps)}` : ""}${silowy(x.id as string)}` })),
    ...((planIcu.data ?? []) as Record<string, unknown>[]).map((x) => ({ d: x.day as string, t: `${x.sport}: ${jednaLinia(x.name, 80)}, ${czas(n(x.moving_time))}, TSS ${z(n(x.training_load))} (wpisane w intervals.icu)` })),
  ].sort((a, b) => (a.d < b.d ? -1 : 1));
  const ostatniaForma = [...((well.data ?? []) as Record<string, unknown>[])].reverse().find((w) => n(w.ctl) !== null);
  const okres = (o: typeof porownanie.szesc) => {
    const t = Math.max(1, o.tygodnie);
    return `${z(o.tss / t)} TSS i ${czasGodz(o.czas / t)} na tydzień, ${strefyTekst(o.strefy.sekundy)}`;
  };

  const czesci: [string, string][] = [
    ["PROFIL", [`Dziś: ${dzien(dzis)}.`, p?.sports?.length ? `Dyscypliny: ${p.sports.join(", ")}.` : "", wiek(p?.birth_date ?? null, dzis) ? `Wiek: ${wiek(p?.birth_date ?? null, dzis)}.` : "", p?.sex ? `Płeć: ${p.sex}.` : "", p?.goals ? `Cele: ${jednaLinia(p.goals, 800)}` : ""].filter(Boolean).join(" ")],
    ["PROGI", progiTekst(progi)],
    ["ZAWODY", ((zawody.data ?? []) as Record<string, unknown>[]).map((r) => `- ${dzien(r.day as string)} ${jednaLinia(r.name, 100)}${r.sport ? `, ${r.sport}` : ""}${r.distance ? `, ${jednaLinia(r.distance, 60)}` : ""}, priorytet ${r.priority ?? "nieustalony"}${r.goal ? `, cel: ${jednaLinia(r.goal, 200)}` : ""}`).join("\n") || "brak wpisanych zawodów"],
    [
      "WYNIK REGUŁ APLIKACJI (stałe progi, nie AI)",
      [`${NAZWA_ZALECENIA[analiza.zalecenie]}: ${analiza.uzasadnienie}${analiza.tss ? ` Zakres na kolejny tydzień: ${analiza.tss.od}–${analiza.tss.do} TSS.` : ""}`, ...analiza.sygnaly.map((s) => `- ${s.poziom.toUpperCase()} ${s.obszar}: ${s.tytul} (${s.liczby})`), analiza.braki.length ? `Brakuje danych: ${analiza.braki.join(", ")}` : ""].filter(Boolean).join("\n"),
    ],
    ["FORMA", ostatniaForma ? `${ostatniaForma.day}: CTL ${z(n(ostatniaForma.ctl))}, ATL ${z(n(ostatniaForma.atl))}, TSB ${z((n(ostatniaForma.ctl) ?? 0) - (n(ostatniaForma.atl) ?? 0))}` : "brak danych"],
    ["OSTATNIE 6 TYGODNI NA TLE 3 MIESIĘCY", `6 tygodni: ${okres(porownanie.szesc)}\n3 miesiące: ${okres(porownanie.trzy)}`],
    ["TYGODNIE", tygodnie.join("\n")],
    ["TRENINGI Z 6 TYGODNI", treningi.map(wierszTreningu).join("\n") || "brak"],
    ["PLAN (poprzedni, bieżący i następny tydzień; % = % progu)", planWiersze.map((x) => `- ${dzien(x.d)} ${x.t}`).join("\n") || "brak planu"],
    [
      "WELLNESS Z 21 DNI (fatigue, soreness, stress, mood: 1 = najlepiej, 4 = najgorzej)",
      ((well.data ?? []) as Record<string, unknown>[])
        .map((w) => `- ${dzien(w.day as string)} HRV ${z(n(w.hrv))}, tętno spocz. ${z(n(w.resting_hr))}, sen ${n(w.sleep_secs) ? `${z(n(w.sleep_secs)! / 3600, 1)} h` : "–"}${n(w.sleep_score) ? ` (ocena ${z(n(w.sleep_score))})` : ""}, fatigue ${z(n(w.fatigue))}, soreness ${z(n(w.soreness))}, stress ${z(n(w.stress))}, mood ${z(n(w.mood))}, ATL ${z(n(w.atl))}, CTL ${z(n(w.ctl))}${w.comments ? ` | „${jednaLinia(w.comments, 200)}”` : ""}`)
        .join("\n") || "brak",
    ],
    [
      "NOTATKI TYGODNIOWE (samopoczucie 1–5, 5 = najlepsze)",
      ((notatki.data ?? []) as Record<string, unknown>[])
        .map((x) => `- tydzień od ${x.week_start}: samopoczucie ${x.wellbeing}/5${x.wellbeing_text ? ` – ${jednaLinia(x.wellbeing_text)}` : ""}${x.realization_text ? ` | realizacja: ${jednaLinia(x.realization_text)}` : ""}${(x.next_week_tags as string[] | null)?.length ? ` | kolejny tydzień: ${(x.next_week_tags as string[]).join(", ")}` : ""}${x.next_week_text ? ` – ${jednaLinia(x.next_week_text)}` : ""}`)
        .join("\n") || "brak",
    ],
    [
      "BADANIA I PLIKI (kluczowe wartości wpisane przy pliku)",
      ((pliki.data ?? []) as Record<string, unknown>[])
        .map((f) => `- ${f.test_date ?? "bez daty"} ${f.category}: ${jednaLinia(f.title, 120)}${Object.keys((f.metrics as object) ?? {}).length ? ` | ${Object.entries(f.metrics as Record<string, unknown>).map(([k, v]) => `${k}: ${v}`).join(", ").slice(0, 600)}` : ""}${f.note ? ` | ${jednaLinia(f.note, 400)}` : ""}`)
        .join("\n") || "brak",
    ],
    ["TWOJE KOMENTARZE DO DNI W KALENDARZU (pisał trener)", ((komentarze.data ?? []) as { day: string; content: string }[]).map((k) => `- ${k.day}: ${jednaLinia(k.content, 300)}`).join("\n") || "brak"],
    ["PYTANIA ZAWODNIKA DO JEGO ASYSTENTA AI Z 30 DNI", ((pytania.data ?? []) as { created_at: string; content: string }[]).map((x) => `- ${x.created_at.slice(0, 10)}: „${jednaLinia(x.content, 250)}”`).join("\n") || "brak"],
    ["PAMIĘĆ O TYM ZAWODNIKU", pamiecTekst((pamiec.data ?? []) as WpisPamieci[]) || "jeszcze pusta"],
  ];
  return { tekst: czesci.map(([t, v]) => `## ${t}\n${v}`).join("\n\n"), progi };
}

export const etykietaDnia = (d: string) => dataPL(d, { day: "numeric", month: "long", year: "numeric" });
