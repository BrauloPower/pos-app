import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { jestOcena, skrotOceny } from "@/lib/silownia/ocena";
import { wykonaniaSilowe } from "@/lib/silownia/wyniki-serwer";
import { dodajDni, dzisiaj, krotkiDzien, poniedzialek } from "@/lib/daty";
import { czas, type RodzajSportu } from "@/lib/format-sport";
import { ocenaZ } from "@/lib/ocena";
import { progiZawodnika } from "@/lib/plan/progi-serwer";
import { instrukcjeAsystenta } from "./asystent-instrukcje";
import { klientAI, type KlientAI } from "./klient";
import { krokiSkrotem, osobyDoUkrycia, progiTekst } from "./kontekst";
import { petla } from "./petla";
import { bezDanych, filtruj, KOLUMNY_REKORDOW, MIARY, najlepsze, widoczneMiary, wierszRekordu, type Miara, type TreningR } from "./rekordy";
import type { Zdarzenie } from "./typy";
import type { Dostawca, Zuzycie } from "./ustawienia";

const MAKS_HISTORII = 20;
const SPORTY = ["rower", "bieg", "plywanie", "silownia", "inne"] as const;
const jednaLinia = (t: unknown, max = 300) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const data = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);

export interface PytanieZawodnika {
  /** Sesja zawodnika: RLS wpuszcza tylko do jego danych. */
  supabase: SupabaseClient;
  /** Klient serwera: udostępnione zasady trenera i lista nazwisk do ukrycia. */
  admin: SupabaseClient;
  athleteId: string; // sprawdzona zgoda
  dostawca: Dostawca;
  klucz: string;
  region: string;
  model: string;
  nazwa: string;
  sesja: string;
  pytanie: string;
  widoczny: (wskaznik: string) => boolean;
  wyslij: (z: Zdarzenie) => void;
  klient?: KlientAI;
}

const zakres = {
  sport: { type: "string", enum: ["wszystkie", ...SPORTY] },
  od: { type: "string", description: "RRRR-MM-DD, pomiń dla całej historii" },
  do: { type: "string", description: "RRRR-MM-DD" },
} as const;

const narzedziaAsystenta = (miary: Miara[]): Anthropic.Tool[] => [
  {
    name: "rekordy",
    description: "Najlepszy trening zawodnika w każdej mierze (czas, dystans, moc, obciążenie itd.) z całej historii albo z okresu. Użyj przy pytaniu o najlepszy trening lub rekordy.",
    input_schema: { type: "object", properties: { ...zakres }, required: ["sport"] },
  },
  {
    name: "szukaj_treningow",
    description: "Lista treningów zawodnika posortowana według daty albo wybranej miary, od największej. Użyj przy pytaniu o najdłuższy, najszybszy, konkretny lub ostatni trening.",
    input_schema: {
      type: "object",
      properties: { ...zakres, nazwa: { type: "string", description: "Fragment nazwy treningu" }, sortuj: { type: "string", enum: ["najnowsze", "najstarsze", ...miary] }, ile: { type: "integer", description: "1–15, domyślnie 5" } },
      required: ["sport", "sortuj"],
    },
  },
  {
    name: "wiadomosc_do_trenera",
    description: "Pokazuje zawodnikowi szkic wiadomości do trenera. Zawodnik może go poprawić i sam wysyła. Nie mów, że wiadomość została wysłana.",
    input_schema: { type: "object", properties: { tresc: { type: "string", description: "Wiadomość w pierwszej osobie, jak od zawodnika, 1–4 zdania, konkretnie: co się stało i o co prosi" } }, required: ["tresc"] },
  },
];

const OPIS_PRACY = { rekordy: "Szukam rekordów…", szukaj_treningow: "Przeglądam Twoje treningi…", wiadomosc_do_trenera: "Piszę szkic do trenera…" };

async function wszystkieTreningi(supabase: SupabaseClient, id: string): Promise<TreningR[]> {
  const w: TreningR[] = [];
  for (let i = 0; i < 6; i++) {
    const { data: d, error } = await supabase.from("activities").select(KOLUMNY_REKORDOW).eq("athlete_id", id).order("day", { ascending: false }).order("id").range(i * 1000, i * 1000 + 999);
    if (error) throw new Error(error.message);
    w.push(...((d ?? []) as TreningR[]));
    if ((d ?? []).length < 1000) break;
  }
  return w;
}

/** Tylko to, co zawodnik i tak widzi w aplikacji. Bez wellness, badań, analizy dla trenera i jego notatnika. */
async function kontekstDlaZawodnika(q: PytanieZawodnika, dzis: string): Promise<string> {
  const { supabase, athleteId: id, widoczny } = q;
  const pon = poniedzialek(dzis);
  const [profil, progi, plan, planIcu, akt, zawody, forma, komentarze, silownia] = await Promise.all([
    supabase.from("athlete_profiles").select("sports, goals").eq("athlete_id", id).maybeSingle(),
    progiZawodnika(supabase, id),
    supabase.from("plan_items").select("id, day, sport, name, description, steps, duration_secs, tss_est").eq("athlete_id", id).gte("day", dodajDni(pon, -7)).lte("day", dodajDni(pon, 13)).order("day"),
    supabase.from("planned_workouts").select("id, day, sport, name, moving_time, training_load").eq("athlete_id", id).is("external_id", null).gte("day", dodajDni(pon, -7)).lte("day", dodajDni(pon, 13)).order("day"),
    supabase.from("activities").select(`${KOLUMNY_REKORDOW}, plan_id, app_plan_id, activity_feedback(feel, fatigue, comment)`).eq("athlete_id", id).gte("day", dodajDni(dzis, -14)).lte("day", dzis).order("day"),
    supabase.from("races").select("name, day, sport, distance, priority, goal").eq("athlete_id", id).gte("day", dzis).order("day").limit(6),
    supabase.from("wellness").select("day, ctl, atl").eq("athlete_id", id).lte("day", dzis).gte("day", dodajDni(dzis, -7)).order("day", { ascending: false }).limit(7),
    supabase.from("plan_comments").select("day, content").eq("athlete_id", id).eq("visible", true).gte("day", dodajDni(pon, -7)).lte("day", dodajDni(pon, 13)).order("day"),
    wykonaniaSilowe(supabase, { zawodnik: id, od: dodajDni(pon, -7), do: dodajDni(pon, 13) }),
  ]);
  const dzien = (d: unknown) => `${d} (${krotkiDzien(d as string)})`;
  const miary = widoczneMiary(widoczny);
  const treningi = (akt.data ?? []) as unknown as (TreningR & { plan_id: string | null; app_plan_id: string | null; activity_feedback?: unknown })[];
  const zrobione = new Set([...treningi.flatMap((t) => [t.plan_id, t.app_plan_id]).filter(Boolean), ...silownia.keys()]);
  const tss = (x: unknown) => (widoczny("training_load") && x ? `, TSS ${Math.round(Number(x))}` : "");
  const ocenaSilowni = (id: string) => {
    const o = silownia.get(id)?.uwagi?.ocena;
    return jestOcena(o) ? ` (${[skrotOceny(o), o.uwaga ? `uwaga: „${jednaLinia(o.uwaga, 300)}”` : ""].filter(Boolean).join(", ")})` : "";
  };
  const stan = (x: Record<string, unknown>) => (zrobione.has(x.id as string) ? ` — WYKONANY${ocenaSilowni(x.id as string)}` : (x.day as string) < dzis ? " — brak wykonania w danych" : "");
  const wiersze = [
    ...((plan.data ?? []) as Record<string, unknown>[]).map((x) => ({ d: x.day as string, t: `${x.sport}: ${jednaLinia(x.name, 80)}, ${czas(x.duration_secs as number)}${tss(x.tss_est)}${krokiSkrotem(x.steps) ? ` | ${krokiSkrotem(x.steps)}` : ""}${x.description ? ` | opis trenera: „${jednaLinia(x.description, 500)}”` : ""}${stan(x)}` })),
    ...((planIcu.data ?? []) as Record<string, unknown>[]).map((x) => ({ d: x.day as string, t: `${x.sport}: ${jednaLinia(x.name, 80)}, ${czas(x.moving_time as number)}${tss(x.training_load)}${stan(x)}` })),
  ].sort((a, b) => a.d.localeCompare(b.d));
  const f = ((forma.data ?? []) as { day: string; ctl: number | null; atl: number | null }[]).find((x) => x.ctl !== null);
  const p = profil.data as { sports?: string[]; goals?: string | null } | null;
  const czesci: [string, string][] = [
    ["ZAWODNIK", [`Dziś: ${dzien(dzis)}.`, p?.sports?.length ? `Dyscypliny: ${p.sports.join(", ")}.` : "", p?.goals ? `Cele: ${jednaLinia(p.goals, 500)}` : ""].filter(Boolean).join(" ")],
    ["PROGI", progiTekst(progi)],
    ...(f && widoczny("ctl") ? ([["FORMA", `${f.day}: CTL ${Math.round(Number(f.ctl))}${widoczny("tsb") && f.atl !== null ? `, TSB ${Math.round(Number(f.ctl) - Number(f.atl))}` : ""}`]] as [string, string][]) : []),
    ["ZAWODY", ((zawody.data ?? []) as Record<string, unknown>[]).map((r) => `- ${dzien(r.day)} ${jednaLinia(r.name, 100)}${r.distance ? `, ${jednaLinia(r.distance, 60)}` : ""}, priorytet ${r.priority ?? "nieustalony"}${r.goal ? `, cel: ${jednaLinia(r.goal, 200)}` : ""}`).join("\n") || "brak"],
    ["PLAN OD TRENERA (poprzedni, bieżący i następny tydzień; % = % progu)", wiersze.map((x) => `- ${dzien(x.d)} ${x.t}`).join("\n") || "brak planu"],
    ["KOMENTARZE TRENERA DO DNI", ((komentarze.data ?? []) as { day: string; content: string }[]).map((k) => `- ${dzien(k.day)} ${jednaLinia(k.content, 500)}`).join("\n") || "brak"],
    [
      "WYKONANE TRENINGI Z 14 DNI",
      treningi
        .map((t) => {
          const o = ocenaZ(t);
          const ocena = [o?.feel ? `samopoczucie ${o.feel}/10` : "", o?.fatigue ? `zmęczenie ${o.fatigue}/10` : "", o?.comment ? `komentarz: „${jednaLinia(o.comment)}”` : ""].filter(Boolean).join(", ");
          return bezDanych(t) ? `- ${t.day} trening ze Stravy, bez danych` : `- ${wierszRekordu(t, miary)}${ocena ? ` | ${ocena}` : ""}`;
        })
        .join("\n") || "brak",
    ],
  ];
  return czesci.map(([t, v]) => `## ${t}\n${v}`).join("\n\n");
}

export async function zapytajAsystenta(q: PytanieZawodnika): Promise<{ tekst: string; wiadomosci: string[]; zuzycie: Zuzycie }> {
  const { supabase, admin, athleteId } = q;
  const dzis = dzisiaj();
  const [ukryj, kontekst, zasady, historia] = await Promise.all([
    osobyDoUkrycia(admin, athleteId),
    kontekstDlaZawodnika(q, dzis),
    admin.from("ai_memory").select("athlete_id, content").eq("dla_zawodnika", true).eq("status", "aktywna").or(`athlete_id.is.null,athlete_id.eq.${athleteId}`).order("created_at").limit(100),
    supabase.from("asystent_wiadomosci").select("role, content").eq("athlete_id", athleteId).eq("session_id", q.sesja).order("id", { ascending: false }).limit(MAKS_HISTORII),
  ]);
  const poprzednie = ((historia.data ?? []) as { role: "user" | "assistant"; content: string }[]).reverse();
  while (poprzednie.length && poprzednie[0].role !== "user") poprzednie.shift();
  const udostepnione = ((zasady.data ?? []) as { athlete_id: string | null; content: string }[]).filter((z) => z.athlete_id === null || z.athlete_id === athleteId);

  const miary = widoczneMiary(q.widoczny);
  const wiadomosci: string[] = [];
  let cache: Promise<TreningR[]> | null = null;
  const treningi = () => (cache ??= wszystkieTreningi(supabase, athleteId));

  const wykonaj = async (nazwa: string, wejscie: unknown): Promise<{ tresc: string; blad?: boolean }> => {
    const w = (wejscie && typeof wejscie === "object" ? wejscie : {}) as Record<string, unknown>;
    if (nazwa === "wiadomosc_do_trenera") {
      const tresc = typeof w.tresc === "string" ? w.tresc.trim().slice(0, 1500) : "";
      if (!tresc) return { tresc: "Brak treści.", blad: true };
      wiadomosci.push(tresc);
      q.wyslij({ t: "wiadomosc", v: tresc });
      return { tresc: "Zawodnik widzi szkic pod odpowiedzią i sam decyduje, czy go wysłać." };
    }
    if (nazwa !== "rekordy" && nazwa !== "szukaj_treningow") return { tresc: "Nie ma takiego narzędzia.", blad: true };
    const wszystkie = await treningi();
    const sport = (SPORTY as readonly string[]).includes(String(w.sport)) ? (w.sport as RodzajSportu) : null;
    const lista = filtruj(wszystkie, { sport, od: data(w.od), do: data(w.do), nazwa: typeof w.nazwa === "string" ? w.nazwa.trim() : null });
    const puste = wszystkie.filter(bezDanych).length;
    const uwaga = `${wszystkie.length ? `Historia w aplikacji sięga ${wszystkie.at(-1)!.day}.` : "Zawodnik nie ma jeszcze treningów."}${puste ? ` ${puste} treningów ze Stravy nie ma danych, więc nie biorą udziału w porównaniu.` : ""}`;
    if (!lista.length) return { tresc: `Nic nie znaleziono. ${uwaga}` };
    if (nazwa === "rekordy") {
      const w2 = miary.flatMap((m) => najlepsze(lista, m).map((t) => `- ${MIARY[m].nazwa}: ${ukryj(wierszRekordu(t, miary))}`));
      return { tresc: `${w2.join("\n") || "Brak wartości do porównania."}\n${uwaga} Średnie moce, prędkość i tętno liczone z treningów od 20 minut.` };
    }
    const ile = Math.min(15, Math.max(1, Math.round(Number(w.ile)) || 5));
    const s = String(w.sortuj);
    const wynik = (miary as string[]).includes(s) ? najlepsze(lista, s as Miara, ile) : [...lista].sort((a, b) => (s === "najstarsze" ? a.day.localeCompare(b.day) : b.day.localeCompare(a.day))).slice(0, ile);
    return { tresc: `Pasuje ${lista.length} treningów, pokazano ${wynik.length}:\n${wynik.map((t) => `- ${ukryj(wierszRekordu(t, miary))}`).join("\n")}\n${uwaga}` };
  };

  const { tekst, zuzycie } = await petla({
    klient: q.klient ?? klientAI(q.dostawca, q.klucz, q.region),
    model: q.model,
    system: [
      {
        type: "text",
        text: `${instrukcjeAsystenta(q.nazwa)}\n\n## ZASADY TRENERA (możesz się na nie powołać)\n${udostepnione.map((z) => `- ${ukryj(z.content)}`).join("\n") || "Trener nie udostępnił jeszcze zasad."}`,
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [
      ...poprzednie.map((w): Anthropic.MessageParam => ({ role: w.role, content: ukryj(w.content) })),
      { role: "user", content: [{ type: "text", text: `<dane>\n${ukryj(kontekst)}\n</dane>`, cache_control: { type: "ephemeral" } }, { type: "text", text: ukryj(q.pytanie) }] },
    ],
    tools: narzedziaAsystenta(miary),
    effort: "medium",
    maksRund: 5,
    maksTokenow: 6000,
    opisPracy: OPIS_PRACY,
    wykonaj,
    wyslij: q.wyslij,
  });
  if (tekst) return { tekst, wiadomosci, zuzycie };
  const zapas = wiadomosci.length ? "Przygotowałem wiadomość do trenera." : "Nie udało mi się odpowiedzieć. Zapytaj inaczej albo napisz do trenera.";
  q.wyslij({ t: "tekst", v: zapas });
  return { tekst: zapas, wiadomosci, zuzycie };
}
