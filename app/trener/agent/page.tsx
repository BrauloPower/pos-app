import Link from "next/link";
import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import { WpisPamieciKarta } from "@/components/ai/WpisPamieciKarta";
import { getAppSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import type { WiadomoscAI, WpisPamieci } from "@/lib/ai/typy";
import { kosztUsd, MODELE, REGIONY, ustawieniaAI, type Zuzycie } from "@/lib/ai/ustawienia";
import { polaczBedrock } from "./actions";
import { BazaWiedzy, type Dokument } from "./BazaWiedzy";
import { HistoriaRozmow, type RozmowaNaLiscie } from "./HistoriaRozmow";
import { NowyWpis } from "./NowyWpis";
import { Odlacz } from "./Odlacz";

export const metadata = { title: "Agent AI" };

const WIDOKI = { pamiec: "Pamięć i zasady", wiedza: "Baza wiedzy", rozmowy: "Rozmowy", polaczenie: "Połączenie" } as const;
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
        <h1 className="m-0 mr-2 text-xl font-extrabold">Agent AI</h1>
        {(Object.keys(WIDOKI) as Widok[]).map((k) => (
          <Link key={k} href={`/trener/agent?widok=${k}`} aria-current={k === w ? "page" : undefined} className={`min-h-8 px-3 ${k === w ? "przycisk" : "przycisk-jasny"}`}>
            {WIDOKI[k]}
          </Link>
        ))}
      </div>
      {!ust.polaczony && w !== "polaczenie" && (
        <p className="m-0 rounded-lg bg-blekit p-3 text-sm">
          Agent nie jest jeszcze połączony z modelem AI. Zasady i dokumenty możesz dodawać już teraz. <Link href="/trener/agent?widok=polaczenie" className="font-bold">Połącz agenta</Link>
        </p>
      )}
      {w === "pamiec" && <Pamiec zawodnicy={zawodnicy} nazwy={nazwy} wybrany={z && nazwy[z] ? z : null} />}
      {w === "wiedza" && <Wiedza />}
      {w === "rozmowy" && <Rozmowy nazwy={nazwy} />}
      {w === "polaczenie" && <Polaczenie ust={ust} zawodnicy={zawodnicy} />}
    </>
  );
}

async function Pamiec({ zawodnicy, nazwy, wybrany }: { zawodnicy: { id: string; nazwa: string }[]; nazwy: Record<string, string>; wybrany: string | null }) {
  const supabase = await createClient();
  const { data } = await supabase.from("ai_memory").select("id, athlete_id, category, content, status, origin, basis").neq("status", "odrzucona").order("created_at", { ascending: false }).limit(1000);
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
          <h2 className="naglowek">Wnioski agenta do zatwierdzenia ({propozycje.length})</h2>
          <div className="grid gap-2 lg:grid-cols-2">
            {propozycje.map((p) => (
              <WpisPamieciKarta key={p.id} wpis={p} podpis={p.athlete_id ? (nazwy[p.athlete_id] ?? "Zawodnik") : "Zasada ogólna"} />
            ))}
          </div>
        </section>
      )}
      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Twoje zasady</h2>
        <p className="m-0 text-[13px] text-szary">Twoja metodyka i sposób pracy. Agent stosuje je u wszystkich zawodników i stawia przed badaniami.</p>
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
            {oZawodniku.length === 0 && <p className="m-0 text-[13px] text-szary">Agent nic jeszcze nie wie o tej osobie poza danymi z treningów.</p>}
          </>
        ) : (
          <p className="m-0 text-[13px] text-szary">Wybierz zawodnika, żeby zobaczyć i poprawić, co agent o nim pamięta.</p>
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

async function Polaczenie({ ust, zawodnicy }: { ust: ReturnType<typeof ustawieniaAI>; zawodnicy: { id: string; nazwa: string }[] }) {
  const supabase = await createClient();
  const miesiac = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" }).slice(0, 7);
  const [{ data: zuzycie }, { data: zgody }] = await Promise.all([
    supabase.from("ai_messages").select("usage").eq("role", "assistant").gte("created_at", `${miesiac}-01`).limit(5000),
    supabase.from("current_consents").select("user_id, type, granted").in("type", ["ai", "health_data"]),
  ]);
  const koszt = (zuzycie ?? []).reduce((s, x) => s + kosztUsd(x.usage as Zuzycie), 0);
  const ma = (id: string, typ: string) => (zgody ?? []).some((g) => g.user_id === id && g.type === typ && g.granted);
  const bez = zawodnicy.filter((o) => !(ma(o.id, "ai") && ma(o.id, "health_data")));

  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <section className="karta flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="naglowek">Claude w Amazon Bedrock</h2>
          <span className={`znaczek ${ust.polaczony ? "bg-ok-tlo text-ok" : "bg-tlo text-szary"}`}>{ust.polaczony ? "połączono" : "niepołączone"}</span>
        </div>
        <FormularzAkcji akcja={polaczBedrock} przycisk={ust.polaczony ? "Sprawdź i zapisz" : "Połącz"} className="flex flex-col gap-2">
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Klucz API Amazon Bedrock</span>
            <input name="klucz" type="password" autoComplete="off" className="pole" placeholder={ust.polaczony ? "zapisany – wpisz tylko, żeby zmienić" : "wklej klucz"} required={!ust.polaczony} />
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Region (musi być ten sam, w którym powstał klucz)</span>
            <select name="region" className="pole" defaultValue={ust.region}>
              {REGIONY.map((r) => (
                <option key={r.kod} value={r.kod}>{`${r.nazwa} (${r.kod})`}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Model</span>
            <select name="model" className="pole" defaultValue={ust.model}>
              {MODELE.map((m) => (
                <option key={m.id} value={m.id}>{m.nazwa}</option>
              ))}
            </select>
          </label>
        </FormularzAkcji>
        {ust.polaczony && <Odlacz />}
        <details className="text-[13px]" open={!ust.polaczony}>
          <summary className="cursor-pointer font-bold text-glowny">Jak zdobyć klucz</summary>
          <ol className="mt-2 mb-0 flex flex-col gap-1.5 pl-5">
            <li>Załóż konto na aws.amazon.com i dodaj kartę.</li>
            <li>W prawym górnym rogu konsoli wybierz region w UE, np. Europe (Frankfurt).</li>
            <li>Otwórz Amazon Bedrock i sprawdź w katalogu modeli, czy masz dostęp do modeli Claude. Przy pierwszym użyciu AWS może poprosić o krótki opis zastosowania.</li>
            <li>W Bedrock otwórz „API keys” i utwórz klucz długoterminowy z datą ważności.</li>
            <li>Wklej klucz powyżej. Nie wysyłaj go nikomu, także na czacie.</li>
            <li>W AWS Budgets ustaw limit z powiadomieniem, np. 20 USD na miesiąc.</li>
          </ol>
        </details>
      </section>
      <section className="karta flex flex-col gap-2 text-sm">
        <h2 className="naglowek">Koszt i dane</h2>
        <p className="m-0">
          Ten miesiąc: ok. <b>{koszt.toFixed(2).replace(".", ",")} USD</b> (liczba odpowiedzi: {(zuzycie ?? []).length}). To szacunek, rachunek wystawia AWS.
        </p>
        <p className="m-0 text-szary">Zapytania są przetwarzane w regionach Unii Europejskiej. Agent dostaje dane bez imion i nazwisk. Zdrobnienia i ksywki wpisane w komentarzach mogą się jednak przedostać.</p>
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
