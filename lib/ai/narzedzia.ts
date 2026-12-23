import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dodajDni, dzisiaj } from "@/lib/daty";
import type { ProgiSportow } from "@/lib/plan/progi";
import { KOLUMNY_PAMIECI, KOLUMNY_TRENINGU, wierszTreningu } from "./kontekst";
import { podsumowanieDlaAgenta, SCHEMAT_TRENINGU, sprawdzTrening } from "./trening";
import { KATEGORIE_PAMIECI, type Dodatki, type WpisPamieci, type Zdarzenie } from "./typy";

export interface Otoczenie {
  supabase: SupabaseClient;
  athleteId: string | null; // tylko zawodnik ze zgodą na AI
  sesja: string;
  progi: ProgiSportow | null;
  ukryj: (t: string) => string;
  wyslij: (z: Zdarzenie) => void;
  dodatki: Required<Pick<Dodatki, "treningi" | "pamiec">>;
}

const slowa = { type: "array" as const, items: { type: "string" as const }, description: "3–12 pojedynczych słów lub ich początków bez końcówek, także synonimy i odpowiedniki angielskie, np. [\"prog\", \"próg\", \"threshold\", \"mlecz\"]" };

export function narzedzia(zZawodnikiem: boolean): Anthropic.Tool[] {
  const lista: Anthropic.Tool[] = [
    {
      name: "zaproponuj_trening",
      description: "Pokazuje trenerowi gotowy trening z wykresem, który można otworzyć w edytorze i zapisać. Wywołaj za każdym razem, gdy trening ma powstać lub się zmienić.",
      input_schema: SCHEMAT_TRENINGU as unknown as Anthropic.Tool.InputSchema,
    },
    {
      name: "szukaj_w_bazie_wiedzy",
      description: "Szuka fragmentów w dokumentach wgranych przez trenera (jego metodyka, artykuły, książki). Jedyne miejsce, z którego możesz cytować badania.",
      input_schema: { type: "object", properties: { slowa }, required: ["slowa"] },
    },
    {
      name: "szukaj_w_rozmowach",
      description: "Szuka w poprzednich rozmowach z trenerem na ten sam temat (o tym zawodniku albo ogólnych). Użyj, gdy trener nawiązuje do czegoś, czego nie ma w tej rozmowie.",
      input_schema: { type: "object", properties: { slowa }, required: ["slowa"] },
    },
    {
      name: "zapamietaj",
      description: "Zapisuje trwałą informację na przyszłość.",
      input_schema: {
        type: "object",
        properties: {
          dotyczy: { type: "string", enum: zZawodnikiem ? ["zawodnik", "wszyscy"] : ["wszyscy"], description: "zawodnik = ten, o którym rozmawiacie; wszyscy = zasada trenera" },
          kategoria: { type: "string", enum: [...KATEGORIE_PAMIECI] },
          tresc: { type: "string", description: "Jedno konkretne zdanie, zrozumiałe bez tej rozmowy, do 600 znaków" },
          kto: { type: "string", enum: ["trener", "wniosek"], description: "trener = powiedział to trener w tej rozmowie; wniosek = Twój wniosek z danych" },
          podstawa: { type: "string", description: "Daty i liczby, z których to wynika" },
        },
        required: ["dotyczy", "kategoria", "tresc", "kto"],
      },
    },
    {
      name: "popraw_pamiec",
      description: "Zmienia albo usuwa wpis w pamięci, gdy trener mówi, że jest nieaktualny lub błędny.",
      input_schema: {
        type: "object",
        properties: { id: { type: "string", description: "Identyfikator z nawiasu kwadratowego" }, tresc: { type: "string", description: "Nowa treść; pomiń, gdy usuwasz" }, usun: { type: "boolean" } },
        required: ["id"],
      },
    },
  ];
  if (zZawodnikiem)
    lista.push({
      name: "historia_treningow",
      description: "Starsze treningi zawodnika z oceną i komentarzem (ostatnie 6 tygodni masz już w danych). Przydatne do sprawdzenia, jak reagował na podobne treningi.",
      input_schema: {
        type: "object",
        properties: {
          od: { type: "string", description: "RRRR-MM-DD" },
          do: { type: "string", description: "RRRR-MM-DD" },
          sport: { type: "string", description: "np. Ride, Run, Swim; pomiń dla wszystkich" },
          tylko_z_komentarzem: { type: "boolean" },
        },
        required: ["od", "do"],
      },
    });
  return lista;
}

export const OPIS_PRACY: Record<string, string> = {
  zaproponuj_trening: "Rozpisuję trening…",
  szukaj_w_bazie_wiedzy: "Szukam w bazie wiedzy…",
  szukaj_w_rozmowach: "Sprawdzam wcześniejsze rozmowy…",
  zapamietaj: "Zapisuję w pamięci…",
  popraw_pamiec: "Poprawiam pamięć…",
  historia_treningow: "Przeglądam starsze treningi…",
};

type Wynik = { tresc: string; blad?: boolean };
const tekst = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const lista = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string").slice(0, 24) : []);
const data = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);

export async function wykonaj(nazwa: string, wejscie: unknown, o: Otoczenie): Promise<Wynik> {
  const w = (wejscie && typeof wejscie === "object" ? wejscie : {}) as Record<string, unknown>;
  switch (nazwa) {
    case "zaproponuj_trening": {
      const r = sprawdzTrening(w);
      if ("bledy" in r) return { tresc: `Treningu nie pokazano. Popraw i wywołaj ponownie:\n- ${r.bledy.join("\n- ")}`, blad: true };
      o.dodatki.treningi.push(r.trening);
      o.wyslij({ t: "trening", v: r.trening });
      return { tresc: podsumowanieDlaAgenta(r.trening, o.progi) };
    }
    case "szukaj_w_bazie_wiedzy": {
      const { data: d, error } = await o.supabase.rpc("szukaj_wiedzy", { p_slowa: lista(w.slowa), p_ile: 6 });
      if (error) return { tresc: "Wyszukiwanie nie powiodło się.", blad: true };
      const f = (d ?? []) as { title: string; source: string | null; kind: string; content: string }[];
      if (!f.length) return { tresc: "Brak pasujących fragmentów w bazie wiedzy. Nie powołuj się na źródła." };
      return { tresc: f.map((x) => `### ${x.title}${x.source ? ` (${x.source})` : ""}${x.kind === "trener" ? " — materiał trenera, ważniejszy" : ""}\n${o.ukryj(x.content)}`).join("\n\n") };
    }
    case "szukaj_w_rozmowach": {
      const { data: d, error } = await o.supabase.rpc("szukaj_rozmow", { p_athlete: o.athleteId, p_slowa: lista(w.slowa), p_bez: o.sesja, p_ile: 8 });
      if (error) return { tresc: "Wyszukiwanie nie powiodło się.", blad: true };
      const f = (d ?? []) as { created_at: string; role: string; content: string }[];
      return { tresc: f.length ? f.map((x) => `[${x.created_at.slice(0, 10)}, ${x.role === "user" ? "trener" : "asystent"}] ${o.ukryj(x.content)}`).join("\n\n") : "Nic nie znaleziono." };
    }
    case "zapamietaj": {
      const tresc = tekst(w.tresc, 1500);
      if (!tresc) return { tresc: "Brak treści.", blad: true };
      const zawodnik = w.dotyczy === "zawodnik" ? o.athleteId : null;
      if (w.dotyczy === "zawodnik" && !zawodnik) return { tresc: "Nie wybrano zawodnika.", blad: true };
      const odTrenera = w.kto === "trener";
      const { data: d, error } = await o.supabase
        .from("ai_memory")
        .insert({
          athlete_id: zawodnik,
          category: (KATEGORIE_PAMIECI as readonly string[]).includes(String(w.kategoria)) ? w.kategoria : "Inne",
          content: tresc,
          status: odTrenera ? "aktywna" : "propozycja",
          origin: odTrenera ? "trener" : "agent",
          basis: tekst(w.podstawa, 500) || null,
        })
        .select(KOLUMNY_PAMIECI)
        .single();
      if (error || !d) return { tresc: "Nie udało się zapisać.", blad: true };
      o.dodatki.pamiec.push(d as WpisPamieci);
      o.wyslij({ t: "pamiec", v: d as WpisPamieci });
      return { tresc: odTrenera ? "Zapisano." : "Zapisano jako propozycję – trener widzi ją i może zatwierdzić." };
    }
    case "popraw_pamiec": {
      const id = tekst(w.id, 40).replace(/[[\]]/g, "");
      if (id.length < 8) return { tresc: "Niepoprawny identyfikator.", blad: true };
      const q = o.supabase.from("ai_memory").select(KOLUMNY_PAMIECI).neq("status", "odrzucona").limit(1000);
      const { data: d } = await (o.athleteId ? q.or(`athlete_id.is.null,athlete_id.eq.${o.athleteId}`) : q.is("athlete_id", null));
      const wpis = ((d ?? []) as WpisPamieci[]).find((m) => m.id.startsWith(id));
      if (!wpis) return { tresc: "Nie ma takiego wpisu.", blad: true };
      const tresc = tekst(w.tresc, 1500);
      if (!w.usun && !tresc) return { tresc: "Podaj nową treść albo usun = true.", blad: true };
      const zmiana = w.usun ? { status: "odrzucona" as const } : { content: tresc, status: "aktywna" as const, origin: "trener" as const, dla_zawodnika: false };
      const { error } = await o.supabase.from("ai_memory").update(zmiana).eq("id", wpis.id);
      if (error) return { tresc: "Nie udało się zmienić wpisu.", blad: true };
      const nowy = { ...wpis, ...zmiana };
      o.dodatki.pamiec.push(nowy);
      o.wyslij({ t: "pamiec", v: nowy });
      return { tresc: w.usun ? "Usunięto z pamięci." : "Poprawiono." };
    }
    case "historia_treningow": {
      if (!o.athleteId) return { tresc: "Nie wybrano zawodnika.", blad: true };
      const doDnia = data(w.do) ?? dzisiaj();
      const od = data(w.od) ?? dodajDni(doDnia, -90);
      let q = o.supabase.from("activities").select(KOLUMNY_TRENINGU).eq("athlete_id", o.athleteId).gte("day", od).lte("day", doDnia);
      if (typeof w.sport === "string" && /^[A-Za-z]{2,30}$/.test(w.sport)) q = q.eq("sport", w.sport);
      const { data: d, error } = await q.order("day", { ascending: false }).limit(200);
      if (error) return { tresc: "Nie udało się wczytać treningów.", blad: true };
      const ma = (a: Record<string, unknown>) => Boolean(a.description) || Boolean([a.activity_feedback].flat().find((x) => (x as { comment?: string } | null)?.comment));
      const wiersze = ((d ?? []) as Record<string, unknown>[]).filter((a) => !w.tylko_z_komentarzem || ma(a)).slice(0, 80).map(wierszTreningu);
      return { tresc: wiersze.length ? o.ukryj(wiersze.join("\n")) : "Brak treningów w tym okresie." };
    }
    default:
      return { tresc: "Nie ma takiego narzędzia.", blad: true };
  }
}
