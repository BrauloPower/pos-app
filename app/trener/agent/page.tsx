import Link from "next/link";
import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { WpisPamieciKarta } from "@/components/ai/WpisPamieciKarta";
import { getAppSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import type { WiadomoscAI, WpisPamieci } from "@/lib/ai/typy";
import type { AktualnaZgoda } from "@/lib/types";
import { zgodaWazna } from "@/lib/zgody";
import { kosztUsd, ustawieniaAI, type PolaczenieAI, type Zuzycie } from "@/lib/ai/ustawienia";
import { BazaWiedzy, type Dokument } from "./BazaWiedzy";
import { FormularzPolaczenia } from "./FormularzPolaczenia";
import { HistoriaRozmow, type RozmowaNaLiscie } from "./HistoriaRozmow";
import { NowyWpis } from "./NowyWpis";
import { Odlacz } from "./Odlacz";
import { PytaniaZawodnikow, type PytanieNaLiscie } from "./PytaniaZawodnikow";
import { NAZWA_ASYSTENTA } from "@/lib/moduly";

export const metadata = { title: NAZWA_ASYSTENTA };

const WIDOKI = { pamiec: "Pamięć i zasady", wiedza: "Baza wiedzy", pytania: "O co pytają zawodnicy", rozmowy: "Twoje rozmowy", polaczenie: "Połączenie" } as const;
type Widok = keyof typeof WIDOKI;

export default async function StronaAgenta({ searchParams }: { searchParams: Promise<{ widok?: string; z?: string }> }) {
  await requireOnboarded("head_coach");
  const { widok, z } = await searchParams;
  const w: Widok = widok && widok in WIDOKI ? (widok as Widok) : "pamiec";
  const supabase = await createClient();
  const [ustawienia, { data: osoby }] = await Promise.all([
    getAppSettings(),
    supabase.from("profiles").select("id, first_name, last_name, email").eq("role", "athlete").eq("is_active", true).order("last_name"),
  ]);
  const ust = ustawieniaAI(ustawienia.company.ai);
  const zawodnicy = (osoby ?? []).map((o) => ({ id: o.id as string, nazwa: imieNazwisko(o as never) }));
  const nazwy = Object.fromEntries(zawodnicy.map((o) => [o.id, o.nazwa]));

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="m-0 mr-2 text-xl font-extrabold">{NAZWA_ASYSTENTA}</h1>
        {(Object.keys(WIDOKI) as Widok[]).map((k) => (
          <Link key={k} href={`/trener/agent?widok=${k}`} aria-current={k === w ? "page" : undefined} className={`min-h-8 px-3 ${k === w ? "przycisk" : "przycisk-jasny"}`}>
            {WIDOKI[k]}
          </Link>
        ))}
      </div>
      {!ust.polaczony && w !== "polaczenie" && (
        <p className="m-0 rounded-lg bg-blekit p-3 text-sm">
          Asystent nie jest jeszcze połączony z modelem AI. Zasady i dokumenty możesz dodawać już teraz. <Link href="/trener/agent?widok=polaczenie" className="font-bold">Połącz asystenta</Link>
        </p>
      )}
      {w === "pamiec" && <Pamiec zawodnicy={zawodnicy} nazwy={nazwy} wybrany={z && nazwy[z] ? z : null} />}
      {w === "wiedza" && <Wiedza />}
      {w === "pytania" && <Pytania zawodnicy={zawodnicy} wybrany={z && nazwy[z] ? z : null} />}
      {w === "rozmowy" && <Rozmowy nazwy={nazwy} />}
      {w === "polaczenie" && <Polaczenie ust={ust} zawodnicy={zawodnicy} />}
    </>
  );
}

async function Pamiec({ zawodnicy, nazwy, wybrany }: { zawodnicy: { id: string; nazwa: string }[]; nazwy: Record<string, string>; wybrany: string | null }) {
  const supabase = await createClient();
  const { data } = await supabase.from("ai_memory").select("id, athlete_id, category, content, status, origin, basis, dla_zawodnika").neq("status", "odrzucona").order("created_at", { ascending: false }).limit(1000);
  const wpisy = (data ?? []) as WpisPamieci[];
  const propozycje = wpisy.filter((p) => p.status === "propozycja");
  const zasady = wpisy.filter((p) => p.status === "aktywna" && !p.athlete_id);
  const ile = new Map<string, number>();
  for (const p of wpisy) if (p.status === "aktywna" && p.athlete_id) ile.set(p.athlete_id, (ile.get(p.athlete_id) ?? 0) + 1);
  const oZawodniku = wybrany ? wpisy.filter((p) => p.status === "aktywna" && p.athlete_id === wybrany) : [];

  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      {propozycje.length > 0 && (
        <section className="karta flex flex-col gap-2 lg:col-span-2">
          <h2 className="naglowek">Wnioski asystenta do zatwierdzenia ({propozycje.length})</h2>
          <div className="grid gap-2 lg:grid-cols-2">
            {propozycje.map((p) => (
              <WpisPamieciKarta key={p.id} wpis={p} podpis={p.athlete_id ? (nazwy[p.athlete_id] ?? "Zawodnik") : "Zasada ogólna"} />
            ))}
          </div>
        </section>
      )}
      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Twoje zasady</h2>
        <p className="m-0 text-[13px] text-szary">Twoja metodyka i sposób pracy. Asystent stosuje je u wszystkich zawodników i stawia przed badaniami. Zawodnicy ich nie widzą, chyba że przy wpisie klikniesz „udostępnij asystentowi zawodników”.</p>
        <NowyWpis zawodnikId={null} przyklad="np. W tygodniu startowym zostawiam dwa krótkie bodźce powyżej progu i ścinam objętość o połowę." />
        {zasady.map((p) => (
          <WpisPamieciKarta key={p.id + p.content} wpis={p} />
        ))}
        {zasady.length === 0 && <p className="m-0 text-[13px] text-szary">Nie ma jeszcze żadnych zasad.</p>}
      </section>
      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Pamięć o zawodniku</h2>
        <nav aria-label="Zawodnicy" className="flex flex-wrap gap-1.5">
          {zawodnicy.map((o) => (
            <Link key={o.id} href={`/trener/agent?z=${o.id}`} scroll={false} aria-current={o.id === wybrany ? "true" : undefined} className={`min-h-7 rounded-full border px-2.5 py-1 text-[12px] font-semibold no-underline ${o.id === wybrany ? "border-white bg-white text-ciemny" : "border-ramka bg-tlo text-atrament"}`}>
              {o.nazwa}
              {ile.get(o.id) ? ` (${ile.get(o.id)})` : ""}
            </Link>
          ))}
        </nav>
        {wybrany ? (
          <>
            <NowyWpis key={wybrany} zawodnikId={wybrany} przyklad="np. Przed startem potrzebuje rozgrzewki 25 min z 3 rytmami." />
            {oZawodniku.map((p) => (
              <WpisPamieciKarta key={p.id + p.content} wpis={p} />
            ))}
            {oZawodniku.length === 0 && <p className="m-0 text-[13px] text-szary">Asystent nic jeszcze nie wie o tej osobie poza danymi z treningów.</p>}
          </>
        ) : (
          <p className="m-0 text-[13px] text-szary">Wybierz zawodnika, żeby zobaczyć i poprawić, co asystent o nim pamięta.</p>
        )}
      </section>
    </div>
  );
}

async function Wiedza() {
  const supabase = await createClient();
  const { data } = await supabase.from("knowledge_docs").select("id, title, source, kind, active, chars").order("created_at", { ascending: false });
  return <BazaWiedzy dokumenty={(data ?? []) as Dokument[]} />;
}

async function Rozmowy({ nazwy }: { nazwy: Record<string, string> }) {
  const supabase = await createClient();
  const { data } = await supabase.from("ai_messages").select("id, session_id, athlete_id, mode, role, content, created_at").order("id", { ascending: false }).limit(600);
  const mapa = new Map<string, RozmowaNaLiscie>();
  for (const m of [...(data ?? [])].reverse()) {
    const s = m.session_id as string;
    if (!mapa.has(s)) mapa.set(s, { id: s, kogo: m.athlete_id ? (nazwy[m.athlete_id as string] ?? "Zawodnik") : "Ogólna", tryb: m.mode as string, ostatnia: "", wiadomosci: [] });
    const r = mapa.get(s)!;
    r.ostatnia = m.created_at as string;
    r.wiadomosci.push({ id: m.id, role: m.role, content: m.content, extra: {} } as WiadomoscAI);
  }
  return <HistoriaRozmow rozmowy={[...mapa.values()].sort((a, b) => (a.ostatnia < b.ostatnia ? 1 : -1))} />;
}

/** Ostatnie pytania zawodników do ich asystenta, z odpowiedzią po rozwinięciu. */
async function Pytania({ zawodnicy, wybrany }: { zawodnicy: { id: string; nazwa: string }[]; wybrany: string | null }) {
  const supabase = await createClient();
  let q = supabase.from("asystent_wiadomosci").select("id, session_id, athlete_id, role, content, created_at");
  if (wybrany) q = q.eq("athlete_id", wybrany);
  const [{ data }, { data: osoby }] = await Promise.all([
    q.order("id", { ascending: false }).limit(300),
    supabase.from("profiles").select("id, first_name, last_name, email").eq("role", "athlete"), // także nieaktywni
  ]);
  const kto = new Map((osoby ?? []).map((o) => [o.id as string, imieNazwisko(o as never)]));
  const wiersze = (data ?? []) as { id: number; session_id: string; athlete_id: string; role: string; content: string; created_at: string }[];
  const pytania: PytanieNaLiscie[] = [];
  const odpowiedzi = new Map<string, string>(); // najbliższa późniejsza odpowiedź w tej rozmowie
  for (const m of wiersze) {
    if (m.role === "assistant") odpowiedzi.set(m.session_id, m.content);
    else {
      pytania.push({ id: m.id, sesja: m.session_id, zawodnikId: m.athlete_id, kto: kto.get(m.athlete_id) ?? "Zawodnik", kiedy: m.created_at, pytanie: m.content, odpowiedz: odpowiedzi.get(m.session_id) ?? "" });
      odpowiedzi.delete(m.session_id);
    }
  }
  const znaczek = (aktywny: boolean) => `min-h-7 rounded-full border px-2.5 py-1 text-[12px] font-semibold no-underline ${aktywny ? "border-white bg-white text-ciemny" : "border-ramka bg-tlo text-atrament"}`;
  return (
    <section className="karta flex flex-col gap-2">
      <h2 className="naglowek">O co pytają zawodnicy</h2>
      <p className="m-0 text-[13px] text-szary">Najnowsze pytania do asystenta. Kliknij, żeby zobaczyć odpowiedź. Zawodnicy wiedzą, że widzisz te rozmowy.</p>
      <nav aria-label="Zawodnicy" className="flex flex-wrap gap-1.5">
        <Link href="/trener/agent?widok=pytania" className={znaczek(!wybrany)}>Wszyscy</Link>
        {zawodnicy.map((o) => (
          <Link key={o.id} href={`/trener/agent?widok=pytania&z=${o.id}`} className={znaczek(o.id === wybrany)}>{o.nazwa}</Link>
        ))}
      </nav>
      <PytaniaZawodnikow pytania={pytania} />
    </section>
  );
}

async function Polaczenie({ ust, zawodnicy }: { ust: PolaczenieAI; zawodnicy: { id: string; nazwa: string }[] }) {
  const supabase = await createClient();
  const miesiac = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" }).slice(0, 7);
  const [{ data: moje }, { data: zawodnikow }, { data: zgody }] = await Promise.all([
    supabase.from("ai_messages").select("usage").eq("role", "assistant").gte("created_at", `${miesiac}-01`).limit(5000),
    supabase.from("asystent_wiadomosci").select("usage").eq("role", "assistant").gte("created_at", `${miesiac}-01`).limit(5000),
    supabase.from("current_consents").select("user_id, type, granted, document_version").in("type", ["ai", "health_data"]),
  ]);
  const suma = (l: { usage: unknown }[] | null) => (l ?? []).reduce((s, x) => s + kosztUsd(x.usage as Zuzycie), 0);
  const usd = (x: number) => x.toFixed(2).replace(".", ",");
  const ma = (id: string, typ: string) => (zgody ?? []).some((g) => g.user_id === id && g.type === typ && (typ === "health_data" ? g.granted : zgodaWazna(g as AktualnaZgoda)));
  const bez = zawodnicy.filter((o) => !(ma(o.id, "ai") && ma(o.id, "health_data")));

  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <section className="karta flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="naglowek">Połączenie z Claude</h2>
          <span className={`znaczek ${ust.polaczony ? "bg-ok-tlo text-ok" : "bg-tlo text-szary"}`}>{ust.polaczony ? "połączono" : "niepołączone"}</span>
        </div>
        <FormularzPolaczenia ust={ust} />
        {ust.polaczony && <Odlacz />}
      </section>
      <section className="karta flex flex-col gap-2 text-sm">
        <h2 className="naglowek">Koszt i dane</h2>
        <p className="m-0">
          Ten miesiąc: ok. <b>{usd(suma(moje) + suma(zawodnikow))} USD</b>, w tym Twój asystent {usd(suma(moje))} USD (odpowiedzi: {(moje ?? []).length}) i asystent zawodników {usd(suma(zawodnikow))} USD (odpowiedzi: {(zawodnikow ?? []).length}). To szacunek, rachunek wystawia {ust.dostawca === "bedrock" ? "AWS" : "Anthropic"}.
        </p>
        <p className="m-0 text-szary">{ust.dostawca === "bedrock" ? "Zapytania są przetwarzane w regionach Unii Europejskiej." : "Zapytania mogą być przetwarzane i czasowo przechowywane poza UE, m.in. w USA. Zawodnicy są o tym informowani w treści zgody."} Agent dostaje dane bez imion i nazwisk. Zdrobnienia i ksywki wpisane w komentarzach mogą się jednak przedostać.</p>
        <h3 className="m-0 mt-2 text-sm font-bold">Zgody zawodników: {zawodnicy.length - bez.length} z {zawodnicy.length}</h3>
        {bez.length > 0 && (
          <p className="m-0 text-szary">
            Bez zgody: {bez.map((o) => o.nazwa).join(", ")}. {ust.polaczony ? "Zobaczą pytanie o zgodę na ekranie startowym." : "Pytanie o zgodę pojawi się na ich ekranie startowym, gdy połączysz agenta."}
          </p>
        )}
      </section>
    </div>
  );
}
