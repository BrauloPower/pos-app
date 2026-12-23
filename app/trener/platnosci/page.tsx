import Link from "next/link";
import { requireOnboarded, imieNazwisko } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/lib/settings";
import { dzisiaj } from "@/lib/daty";
import { kwotaPL, nazwaMiesiaca } from "@/lib/platnosci";
import { stripeSkonfigurowany, sekret } from "@/lib/stripe";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import { decyzja, dodajNaleznosc, dodajUsluge, polaczStripe, zapiszFakturowo, zapiszPakietZawodnika, zapiszPozycje, zapiszRodzajePakietow } from "./actions";
import { AkcjeNaleznosci, RozlaczStripe, UsunPakiet } from "./AkcjeNaleznosci";
import { CofnijWplate, WplataReczna, type SaldoZawodnika } from "./WplataReczna";

export const metadata = { title: "Płatności" };

const ZAKLADKI = [
  ["naleznosci", "Należności"],
  ["zawodnicy", "Pakiety i usługi zawodników"],
  ["prosby", "Prośby i zamówienia"],
  ["oferta", "Oferta"],
  ["ustawienia", "Stripe i faktury"],
] as const;

const RODZAJ = { pakiet: "Pakiet (miesięcznie)", dodatek: "Dodatek", usluga: "Usługa / wyjazd" } as const;
const METODA = { stripe: "online", przelew: "przelew", gotowka: "gotówka", blik: "BLIK", inna: "inna" } as Record<string, string>;

export default async function Platnosci({ searchParams }: { searchParams: Promise<{ t?: string; z?: string; s?: string }> }) {
  await requireOnboarded("head_coach");
  const { t = "naleznosci", z, s = "otwarte" } = await searchParams;
  const supabase = await createClient();
  const dzis = dzisiaj();
  const poczMies = `${dzis.slice(0, 7)}-01`;

  const [{ data: zawodnicy }, { data: oferta }, { data: nowe }, { data: rodzaje }, { data: motoryczni }] = await Promise.all([
    supabase.from("profiles").select("id, first_name, last_name, email").eq("role", "athlete").eq("is_active", true).order("last_name"),
    supabase.from("offer_items").select("*").order("kind").order("sort").order("name"),
    supabase.from("orders").select("id").eq("status", "nowe"),
    supabase.from("package_types").select("id, name").order("sort").order("name"),
    supabase.from("profiles").select("id, first_name, last_name, email").eq("role", "sc_coach"),
  ]);
  const nazwa = (id: string) => imieNazwisko(((zawodnicy ?? []).find((x) => x.id === id) ?? { first_name: null, last_name: null, email: "?" }) as never);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="m-0 mr-2 text-xl font-extrabold">Płatności</h1>
        {ZAKLADKI.map(([k, n]) => (
          <Link key={k} href={`/trener/platnosci?t=${k}`} className={`${t === k ? "przycisk" : "przycisk-jasny"} min-h-8`}>
            {n}
            {k === "prosby" && (nowe?.length ?? 0) > 0 ? ` (${nowe!.length})` : ""}
          </Link>
        ))}
      </div>

      {t === "naleznosci" && <Naleznosci s={s} z={z} dzis={dzis} poczMies={poczMies} zawodnicy={zawodnicy ?? []} nazwa={nazwa} motoryczni={new Map((motoryczni ?? []).map((m) => [m.id as string, imieNazwisko(m as never)]))} />}

      {t === "zawodnicy" && (
        <PlanyZawodnikow zawodnicy={zawodnicy ?? []} oferta={oferta ?? []} nazwa={nazwa} />
      )}

      {t === "prosby" && <Prosby nazwa={nazwa} />}

      {t === "oferta" && (
        <div className="grid gap-3 lg:grid-cols-2">
          <section className="karta flex flex-col gap-2">
            <h2 className="naglowek">Nowa pozycja</h2>
            <FormularzPozycji rodzaje={rodzaje ?? []} />
          </section>
          <section className="karta flex flex-col gap-2">
            <h2 className="naglowek">Rodzaje pakietów</h2>
            <p className="m-0 text-sm text-szary">Trener motoryczny widzi tylko rodzaj pakietu zawodnika, bez kwot i zaległości. Pusta nazwa usuwa rodzaj.</p>
            <FormularzAkcji akcja={zapiszRodzajePakietow} przycisk="Zapisz rodzaje" className="flex flex-col gap-2">
              {(rodzaje ?? []).map((r) => (
                <input key={r.id as string} name={`rodzaj.${r.id}`} className="pole" defaultValue={r.name as string} maxLength={80} aria-label={`Rodzaj pakietu: ${r.name}`} />
              ))}
              <input key={`nowy-${rodzaje?.length ?? 0}`} name="nowy" className="pole" placeholder="+ nowy rodzaj" maxLength={80} aria-label="Nowy rodzaj pakietu" />
            </FormularzAkcji>
          </section>
          {(oferta ?? []).map((o) => (
            <section key={o.id as string} className={`karta flex flex-col gap-2 ${o.active ? "" : "opacity-60"}`}>
              <h2 className="naglowek">
                {o.name as string} <span className="text-sm font-semibold text-szary">· {RODZAJ[o.kind as keyof typeof RODZAJ]}</span>
              </h2>
              <FormularzPozycji o={o as never} rodzaje={rodzaje ?? []} />
            </section>
          ))}
        </div>
      )}

      {t === "ustawienia" && <UstawieniaIntegracji />}
    </>
  );
}

function FormularzPozycji({
  o,
  rodzaje,
}: {
  o?: { id: string; kind: string; name: string; description: string | null; price: number; active: boolean; sort: number; package_type_id: string | null; trening_1na1: boolean };
  rodzaje: { id: unknown; name: unknown }[];
}) {
  return (
    <FormularzAkcji zachowaj={!!o} akcja={zapiszPozycje} przycisk={o ? "Zapisz" : "Dodaj"} className="grid gap-2 sm:grid-cols-2">
      {o && <input type="hidden" name="id" value={o.id} />}
      <label className="flex flex-col gap-0.5">
        <span className="etykieta">Rodzaj</span>
        <select name="kind" className="pole" defaultValue={o?.kind ?? "pakiet"}>
          {Object.entries(RODZAJ).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-0.5">
        <span className="etykieta">Cena brutto (zł)</span>
        <input name="price" className="pole" inputMode="decimal" defaultValue={o?.price ?? ""} required />
      </label>
      <label className="flex flex-col gap-0.5 sm:col-span-2">
        <span className="etykieta">Nazwa</span>
        <input name="name" className="pole" defaultValue={o?.name ?? ""} maxLength={120} required />
      </label>
      <label className="flex flex-col gap-0.5 sm:col-span-2">
        <span className="etykieta">Opis (widzi zawodnik)</span>
        <textarea name="description" className="pole min-h-16" defaultValue={o?.description ?? ""} maxLength={2000} />
      </label>
      {(!o || o.kind === "pakiet") && (
        <label className="flex flex-col gap-0.5 sm:col-span-2">
          <span className="etykieta">Rodzaj pakietu (widzi go trener motoryczny)</span>
          <select name="package_type_id" className="pole" defaultValue={o?.package_type_id ?? ""}>
            <option value="">nieustawiony</option>
            {rodzaje.map((r) => (
              <option key={r.id as string} value={r.id as string}>
                {r.name as string}
              </option>
            ))}
          </select>
        </label>
      )}
      {(!o || o.kind !== "pakiet") && (
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="trening_1na1" defaultChecked={o?.trening_1na1 ?? false} className="size-4" /> trening 1/1: trener motoryczny może doliczyć go zawodnikowi (dodatek lub usługa)
        </label>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={o?.active ?? true} className="size-4" /> widoczna dla zawodników
      </label>
      <label className="flex items-center gap-2 text-sm">
        kolejność <input name="sort" className="pole w-16 py-1" inputMode="numeric" defaultValue={o?.sort ?? 0} />
      </label>
    </FormularzAkcji>
  );
}

async function Naleznosci({
  s,
  z,
  dzis,
  poczMies,
  zawodnicy,
  nazwa,
  motoryczni,
}: {
  s: string;
  z?: string;
  dzis: string;
  poczMies: string;
  zawodnicy: { id: string; first_name: string | null; last_name: string | null; email: string }[];
  nazwa: (id: string) => string;
  motoryczni: Map<string, string>;
}) {
  const supabase = await createClient();
  let q = supabase.from("charges").select("*").order("due_date", { ascending: false }).limit(300);
  if (s === "otwarte") q = q.eq("status", "oczekuje");
  else if (s === "zalegle") q = q.eq("status", "oczekuje").lt("due_date", dzis);
  else if (s === "oplacone") q = q.eq("status", "oplacona");
  if (z) q = q.eq("athlete_id", z);
  let ostatnie = supabase
    .from("payments")
    .select("id, athlete_id, amount, method, day, note, payment_allocations(amount, charges(title))")
    .is("cancelled_at", null)
    .order("day", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(z ? 60 : 20);
  if (z) ostatnie = ostatnie.eq("athlete_id", z);
  const [{ data: lista }, { data: otwarte }, { data: wplaty }, { data: salda }, { data: pakiety }, { data: historia }] = await Promise.all([
    q,
    supabase.from("charges").select("id, athlete_id, title, amount, covered, due_date").eq("status", "oczekuje").order("due_date"),
    supabase.from("payments").select("amount").is("cancelled_at", null).gte("day", poczMies),
    supabase.rpc("salda"),
    supabase.from("athlete_subscriptions").select("athlete_id, monthly_price, offer_items(price)").lte("start_month", poczMies).or(`end_month.is.null,end_month.gte.${poczMies}`),
    ostatnie,
  ]);
  const zostalo = (x: { amount: unknown; covered: unknown }) => Number(x.amount) - Number(x.covered);
  const suma = (l: number[]) => l.reduce((a, x) => a + x, 0);
  const zalegle = (otwarte ?? []).filter((x) => (x.due_date as string) < dzis);
  const wTerminie = (otwarte ?? []).filter((x) => (x.due_date as string) >= dzis);
  const saldaZawodnikow: SaldoZawodnika[] = zawodnicy.map((x) => {
    const w = ((salda ?? []) as { athlete_id: string; nadplata: number; do_zaplaty: number; zalegle: number }[]).find((y) => y.athlete_id === x.id);
    return {
      id: x.id,
      nazwa: imieNazwisko(x as never),
      nadplata: Number(w?.nadplata ?? 0),
      doZaplaty: Number(w?.do_zaplaty ?? 0),
      zalegle: Number(w?.zalegle ?? 0),
      miesiecznie: suma((pakiety ?? []).filter((k) => k.athlete_id === x.id).map((k) => Number(k.monthly_price ?? (k.offer_items as unknown as { price: number } | null)?.price ?? 0))),
      otwarte: (otwarte ?? []).filter((o) => o.athlete_id === x.id).map((o) => ({ id: o.id as string, title: o.title as string, due_date: o.due_date as string, zostalo: zostalo(o) })),
    };
  });

  return (
    <>
      <section className="grid grid-cols-3 gap-1.5 sm:gap-2">
        {[
          ["Zaległości", kwotaPL(suma(zalegle.map(zostalo))), `opłaty: ${zalegle.length}`, "text-ostrzezenie"],
          ["Do zapłaty w terminie", kwotaPL(suma(wTerminie.map(zostalo))), `opłaty: ${wTerminie.length}`, ""],
          ["Wpłaty w tym mies.", kwotaPL(suma((wplaty ?? []).map((x) => Number(x.amount)))), `wpłaty: ${wplaty?.length ?? 0}`, "text-ok"],
        ].map(([e, v, p, k]) => (
          <div key={e} className="karta flex min-w-0 flex-col p-2.5 sm:p-6">
            <span className="etykieta">{e}</span>
            <span className={`mt-auto text-base font-extrabold whitespace-nowrap sm:text-xl ${k}`}>{v}</span>
            <span className="text-[12px] text-szary">{p}</span>
          </div>
        ))}
      </section>

      <WplataReczna key={z ?? ""} zawodnicy={saldaZawodnikow} wybrany={saldaZawodnikow.some((x) => x.id === z) ? z! : ""} dzis={dzis} />

      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Opłaty</h2>
        <form action="/trener/platnosci" className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="t" value="naleznosci" />
          <select name="s" defaultValue={s} className="pole w-auto py-1.5">
            <option value="otwarte">Nieopłacone</option>
            <option value="zalegle">Zaległe</option>
            <option value="oplacone">Opłacone</option>
            <option value="wszystkie">Wszystkie</option>
          </select>
          <select name="z" defaultValue={z ?? ""} className="pole w-auto py-1.5">
            <option value="">Wszyscy zawodnicy</option>
            {zawodnicy.map((x) => (
              <option key={x.id} value={x.id}>
                {imieNazwisko(x as never)}
              </option>
            ))}
          </select>
          <button type="submit" className="przycisk-jasny">
            Pokaż
          </button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-[13px] text-szary">
                {["Zawodnik", "Tytuł", "Kwota", "Termin", "Status", ""].map((h) => (
                  <th key={h} className="border-b border-ramka p-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(lista ?? []).length === 0 && (
                <tr>
                  <td colSpan={6} className="p-3 text-szary">
                    Brak należności.
                  </td>
                </tr>
              )}
              {(lista ?? []).map((c) => {
                const zalegla = c.status === "oczekuje" && (c.due_date as string) < dzis;
                return (
                  <tr key={c.id as string} className="border-b border-linia align-top">
                    <td className="p-2">
                      <Link href={`/trener/platnosci?t=naleznosci&s=wszystkie&z=${c.athlete_id}`} className="font-bold">
                        {nazwa(c.athlete_id as string)}
                      </Link>
                    </td>
                    <td className="p-2">
                      {c.title as string}
                      {c.training_day && motoryczni.has(c.created_by as string) && <span className="block text-[11px] text-szary">trener motoryczny: {motoryczni.get(c.created_by as string)}</span>}
                    </td>
                    <td className="p-2 font-mono font-bold">
                      {kwotaPL(c.amount as number)}
                      {c.status === "oczekuje" && Number(c.covered) > 0 && (
                        <span className="block text-[11px] font-normal text-ok">
                          wpłacono {kwotaPL(c.covered as number)}, zostało {kwotaPL(zostalo(c as never))}
                        </span>
                      )}
                    </td>
                    <td className={`p-2 font-mono ${zalegla ? "font-bold text-ostrzezenie" : ""}`}>{(c.due_date as string).split("-").reverse().join(".")}</td>
                    <td className="p-2">
                      {c.status === "oplacona" ? (
                        <span className="znaczek bg-ok-tlo text-ok">
                          opłacona · {METODA[c.paid_method as string] ?? ""}
                          {c.paid_at ? ` · ${new Date(c.paid_at as string).toLocaleDateString("pl-PL")}` : ""}
                        </span>
                      ) : c.status === "anulowana" ? (
                        <span className="znaczek bg-tlo text-szary">anulowana</span>
                      ) : (
                        <span className={`znaczek ${zalegla ? "bg-ostrzezenie-tlo text-ostrzezenie" : "bg-blekit text-glowny"}`}>{zalegla ? "zaległa" : "oczekuje"}</span>
                      )}
                      {c.paid_note && <span className="block text-[11px] text-szary">{c.paid_note as string}</span>}
                      {c.invoice_number && (
                        <span className="block text-[11px]">
                          FV {c.invoice_number as string}{" "}
                          {c.invoice_url && (
                            <a href={c.invoice_url as string} target="_blank" rel="noreferrer">
                              PDF
                            </a>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="p-2">
                      <AkcjeNaleznosci id={c.id as string} status={c.status as string} faktura={!!c.invoice_number} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid items-start gap-3 lg:grid-cols-2">
        <section className="karta flex flex-col gap-2">
          <h2 className="naglowek">Ostatnie wpłaty{z ? `: ${nazwa(z)}` : ""}</h2>
          {(historia ?? []).length === 0 && <p className="m-0 text-sm text-szary">Brak wpłat.</p>}
          <ul className="m-0 flex list-none flex-col p-0 text-sm">
            {(historia ?? []).map((w) => {
              const na = (w.payment_allocations ?? []) as unknown as { amount: number; charges: { title: string } | null }[];
              const wolne = Number(w.amount) - suma(na.map((x) => Number(x.amount)));
              return (
                <li key={w.id as string} className="grid grid-cols-[1fr_auto] gap-x-3 border-t border-linia py-1.5 first:border-t-0">
                  <span className="min-w-0">
                    <b>{nazwa(w.athlete_id as string)}</b>{" "}
                    <span className="text-[13px] text-szary">
                      · {(w.day as string).split("-").reverse().join(".")} · {METODA[w.method as string]}
                    </span>
                    <span className="block text-[12px] text-szary">
                      {[...na.map((x) => `${x.charges?.title ?? "opłata"} (${kwotaPL(x.amount)})`), ...(wolne > 0 ? [`nadpłata ${kwotaPL(wolne)}`] : [])].join(" · ")}
                    </span>
                    {w.note && <span className="block text-[12px] text-szary">„{w.note as string}”</span>}
                  </span>
                  <span className="text-right">
                    <b className="block font-mono text-ok">{kwotaPL(w.amount as number)}</b>
                    {w.method !== "stripe" && <CofnijWplate id={w.id as string} opis={`${kwotaPL(w.amount as number)}, ${nazwa(w.athlete_id as string)}`} />}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="karta flex flex-col gap-2">
          <h2 className="naglowek">Nowa opłata</h2>
          <FormularzAkcji akcja={dodajNaleznosc} przycisk="Dodaj" className="grid gap-2 sm:grid-cols-2">
            <select name="athlete_id" className="pole sm:col-span-2" required defaultValue={z ?? ""}>
              <option value="">Zawodnik…</option>
              {zawodnicy.map((x) => (
                <option key={x.id} value={x.id}>
                  {imieNazwisko(x as never)}
                </option>
              ))}
            </select>
            <input name="title" className="pole sm:col-span-2" placeholder="Tytuł, np. Pakiet Pro – styczeń 2027" maxLength={160} required />
            <input name="amount" className="pole" inputMode="decimal" placeholder="Kwota brutto (zł)" required />
            <input name="due_date" type="date" className="pole" defaultValue={dzis} required />
            <label className="flex flex-col gap-0.5 sm:col-span-2">
              <span className="etykieta">Za miesiąc (opcjonalnie – opłata za pakiet)</span>
              <input name="period_month" type="month" className="pole" />
            </label>
          </FormularzAkcji>
        </section>
      </div>
    </>
  );
}

async function PlanyZawodnikow({
  zawodnicy,
  oferta,
  nazwa,
}: {
  zawodnicy: { id: string; first_name: string | null; last_name: string | null; email: string }[];
  oferta: Record<string, unknown>[];
  nazwa: (id: string) => string;
}) {
  const supabase = await createClient();
  const [{ data: subs }, { data: plany }, { data: uslugi }, { data: otwarte }, { data: salda }] = await Promise.all([
    supabase.from("athlete_subscriptions").select("*, offer_items(name, price)").order("start_month"),
    supabase.from("athlete_billing").select("athlete_id, auto_pay, stripe_pm_label, invoice"),
    supabase.from("charges").select("id, athlete_id, title, amount, due_date, status").neq("kind", "abonament").order("due_date", { ascending: false }).limit(500),
    supabase.from("charges").select("athlete_id, amount, covered, due_date").eq("status", "oczekuje"),
    supabase.rpc("salda"),
  ]);
  const dzis = dzisiaj();
  const biezacy = `${dzis.slice(0, 7)}-01`;
  const pakiety = oferta.filter((o) => o.kind === "pakiet");
  const doUslug = oferta.filter((o) => o.kind !== "pakiet");
  const OpcjePakietow = () => (
    <>
      <option value="">Pakiet…</option>
      {pakiety.map((k) => (
        <option key={k.id as string} value={k.id as string}>
          {k.name as string} ({kwotaPL(k.price as number)}/mies.)
        </option>
      ))}
    </>
  );

  return (
    <>
      <p className="m-0 text-sm text-szary">
        Zawodnik może mieć kilka pakietów naraz. Opłata za każdy pakiet powstaje 1. dnia miesiąca – od „Od miesiąca” do „Do miesiąca” (puste = bez końca).
        Usługi i dodatki to płatności jednorazowe.
      </p>
      <div className="grid gap-2 xl:grid-cols-2">
        {zawodnicy.map((zw) => {
          const jego = (subs ?? []).filter((x) => x.athlete_id === zw.id);
          const b = (plany ?? []).find((x) => x.athlete_id === zw.id);
          const zal = (otwarte ?? []).filter((x) => x.athlete_id === zw.id && (x.due_date as string) < dzis);
          const jegoUslugi = (uslugi ?? []).filter((x) => x.athlete_id === zw.id).slice(0, 8);
          const faktura = (b?.invoice ?? {}) as Record<string, string>;
          const nadplata = Number(((salda ?? []) as { athlete_id: string; nadplata: number }[]).find((x) => x.athlete_id === zw.id)?.nadplata ?? 0);
          return (
            <section key={zw.id} className="karta flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-linia pb-1.5">
                <Link href={`/trener/platnosci?t=naleznosci&s=wszystkie&z=${zw.id}`} className="text-base font-extrabold">
                  {nazwa(zw.id)}
                </Link>
                <span className="flex flex-wrap gap-1 text-[12px]">
                  {zal.length > 0 && (
                    <span className="znaczek bg-ostrzezenie-tlo text-ostrzezenie">zaległość {kwotaPL(zal.reduce((a, x) => a + Number(x.amount) - Number(x.covered), 0))}</span>
                  )}
                  {nadplata > 0 && <span className="znaczek bg-ok-tlo text-ok">nadpłata {kwotaPL(nadplata)}</span>}
                  {b?.auto_pay && b.stripe_pm_label && <span className="znaczek bg-ok-tlo text-ok">automat: {b.stripe_pm_label as string}</span>}
                  {faktura.nip && <span className="znaczek bg-tlo text-szary">FV: {faktura.firma || "firma"} · NIP {faktura.nip}</span>}
                </span>
              </div>

              <span className="etykieta">Pakiety</span>
              {jego.length === 0 && <p className="m-0 text-[13px] text-szary">Brak pakietów.</p>}
              {jego.map((p) => {
                const poz = p.offer_items as { name: string; price: number } | null;
                const aktywny = (p.start_month as string) <= biezacy && (!p.end_month || (p.end_month as string) >= biezacy);
                const przyszly = (p.start_month as string) > biezacy;
                return (
                  <details key={p.id as string} className={`rounded-md border px-2.5 py-1.5 ${aktywny ? "border-glowny bg-blekit/40" : "border-ramka"}`}>
                    <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-2 text-sm">
                      <b>{poz?.name ?? "pakiet usunięty z oferty"}</b>
                      <span className="font-mono">{kwotaPL(p.monthly_price ?? poz?.price)}/mies.</span>
                      <span className="text-[12px] text-szary">
                        {nazwaMiesiaca(p.start_month as string)} – {p.end_month ? nazwaMiesiaca(p.end_month as string) : "bez końca"}
                      </span>
                      <span className={`znaczek ${aktywny ? "bg-ok-tlo text-ok" : przyszly ? "bg-blekit text-glowny" : "bg-tlo text-szary"}`}>
                        {aktywny ? "aktywny" : przyszly ? "od przyszłego mies." : "zakończony"}
                      </span>
                      <span className="ml-auto text-[12px] font-bold text-glowny">edytuj</span>
                    </summary>
                    {p.note && <p className="m-0 mt-1 text-[12px] text-szary">{p.note as string}</p>}
                    <FormularzAkcji zachowaj akcja={zapiszPakietZawodnika} przycisk="Zapisz" className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <input type="hidden" name="id" value={p.id as string} />
                      <input type="hidden" name="athlete_id" value={zw.id} />
                      <select name="item_id" className="pole col-span-2" defaultValue={p.item_id as string}>
                        <OpcjePakietow />
                      </select>
                      <input name="monthly_price" className="pole col-span-2" inputMode="decimal" placeholder="cena indywidualna" defaultValue={(p.monthly_price as number) ?? ""} />
                      <input name="start_month" type="month" className="pole col-span-2" defaultValue={(p.start_month as string).slice(0, 7)} aria-label="Od miesiąca" />
                      <input name="end_month" type="month" className="pole col-span-2" defaultValue={(p.end_month as string | null)?.slice(0, 7) ?? ""} aria-label="Do miesiąca" />
                      <input name="note" className="pole col-span-2 sm:col-span-4" placeholder="notatka (np. rabat rodzinny)" defaultValue={(p.note as string) ?? ""} />
                    </FormularzAkcji>
                    <UsunPakiet id={p.id as string} />
                  </details>
                );
              })}
              <details className="rounded-md border border-dashed border-ramka px-2.5 py-1.5">
                <summary className="cursor-pointer text-sm font-bold text-glowny">+ dodaj pakiet</summary>
                <FormularzAkcji akcja={zapiszPakietZawodnika} przycisk="Dodaj i nalicz" className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <input type="hidden" name="athlete_id" value={zw.id} />
                  <select name="item_id" className="pole col-span-2" required defaultValue="">
                    <OpcjePakietow />
                  </select>
                  <input name="monthly_price" className="pole col-span-2" inputMode="decimal" placeholder="cena indywidualna (opcjonalnie)" />
                  <label className="col-span-2 flex flex-col gap-0.5">
                    <span className="etykieta">Od miesiąca</span>
                    <input name="start_month" type="month" className="pole" defaultValue={biezacy.slice(0, 7)} required />
                  </label>
                  <label className="col-span-2 flex flex-col gap-0.5">
                    <span className="etykieta">Do miesiąca (opcjonalnie)</span>
                    <input name="end_month" type="month" className="pole" />
                  </label>
                  <input name="note" className="pole col-span-2 sm:col-span-4" placeholder="notatka (opcjonalnie)" />
                </FormularzAkcji>
              </details>

              <span className="etykieta mt-1">Usługi i dodatki</span>
              {jegoUslugi.length === 0 && <p className="m-0 text-[13px] text-szary">Brak.</p>}
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[13px]">
                {jegoUslugi.map((u) => (
                  <li key={u.id as string} className="flex flex-wrap items-baseline gap-x-2">
                    <span className="flex-1">{u.title as string}</span>
                    <b className="font-mono">{kwotaPL(u.amount as number)}</b>
                    <span
                      className={`znaczek ${u.status === "oplacona" ? "bg-ok-tlo text-ok" : u.status === "anulowana" ? "bg-tlo text-szary" : (u.due_date as string) < dzis ? "bg-ostrzezenie-tlo text-ostrzezenie" : "bg-blekit text-glowny"}`}
                    >
                      {u.status === "oplacona" ? "opłacona" : u.status === "anulowana" ? "anulowana" : (u.due_date as string) < dzis ? "zaległa" : "do zapłaty"}
                    </span>
                  </li>
                ))}
              </ul>
              <details className="rounded-md border border-dashed border-ramka px-2.5 py-1.5">
                <summary className="cursor-pointer text-sm font-bold text-glowny">+ dodaj usługę / dodatek</summary>
                <FormularzAkcji akcja={dodajUsluge} przycisk="Dodaj" className="mt-2 grid grid-cols-2 gap-2">
                  <input type="hidden" name="athlete_id" value={zw.id} />
                  <select name="item_id" className="pole col-span-2" required defaultValue="">
                    <option value="">Usługa z oferty…</option>
                    {doUslug.map((k) => (
                      <option key={k.id as string} value={k.id as string}>
                        {k.name as string} ({kwotaPL(k.price as number)})
                      </option>
                    ))}
                  </select>
                  <input name="title" className="pole col-span-2" placeholder="opis na płatności (opcjonalnie, np. termin wyjazdu)" />
                  <input name="price" className="pole" inputMode="decimal" placeholder="kwota (puste = z oferty)" />
                  <input name="due_date" type="date" className="pole" defaultValue={dzis} />
                </FormularzAkcji>
              </details>
            </section>
          );
        })}
      </div>
    </>
  );
}

async function Prosby({ nazwa }: { nazwa: (id: string) => string }) {
  const supabase = await createClient();
  const { data } = await supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(100);
  const lista = data ?? [];
  return (
    <section className="karta flex flex-col gap-2">
      {lista.length === 0 && <p className="m-0 text-sm text-szary">Brak próśb i zamówień.</p>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {lista.map((o) => (
          <li key={o.id as string} className={`rounded-md border p-2.5 ${o.status === "nowe" ? "border-akcent" : "border-ramka opacity-80"}`}>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <b>{nazwa(o.athlete_id as string)}</b>
              <span>{o.kind === "zamowienie" ? "zamawia" : "prosi o zmianę pakietu na"}</span>
              <b>{o.item_name as string}</b>
              {o.price != null && <span className="font-mono">{kwotaPL(o.price as number)}</span>}
              <span className="ml-auto text-[12px] text-szary">{new Date(o.created_at as string).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" })}</span>
            </div>
            {o.note && <p className="m-0 mt-1 text-sm">„{o.note as string}”</p>}
            {o.status === "nowe" ? (
              <FormularzAkcji akcja={decyzja} przycisk="Zatwierdź" className="mt-2 flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={o.id as string} />
                <input type="hidden" name="decyzja" value="tak" />
                {o.kind === "zamowienie" && (
                  <>
                    <label className="flex flex-col gap-0.5">
                      <span className="etykieta">Kwota do zapłaty</span>
                      <input name="price" className="pole w-28" inputMode="decimal" defaultValue={(o.price as number) ?? ""} />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="etykieta">Termin</span>
                      <input name="due_date" type="date" className="pole" />
                    </label>
                  </>
                )}
                <input name="coach_note" className="pole min-w-48 flex-1" placeholder="uwagi dla zawodnika (opcjonalnie)" />
              </FormularzAkcji>
            ) : (
              <p className="m-0 mt-1 text-[12px] text-szary">
                {o.status}
                {o.coach_note ? ` – ${o.coach_note}` : ""}
              </p>
            )}
            {o.status === "nowe" && (
              <FormularzAkcji akcja={decyzja} przycisk="Odrzuć" className="mt-1 flex items-end gap-2">
                <input type="hidden" name="id" value={o.id as string} />
                <input type="hidden" name="decyzja" value="nie" />
                <input name="coach_note" className="pole flex-1 py-1.5" placeholder="powód odrzucenia (opcjonalnie)" />
              </FormularzAkcji>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

async function UstawieniaIntegracji() {
  const [{ company }, stripeOk, fakturowoOk] = await Promise.all([getAppSettings(), stripeSkonfigurowany(), sekret("fakturowo_api_id").then(Boolean)]);
  const u = company.platnosci ?? {};
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Stripe</h2>
        <p className="m-0 text-sm">
          Status: {stripeOk ? <b className="text-ok">połączono</b> : <b className="text-ostrzezenie">niepołączono</b>}
          {u.stripe_webhook_url ? <span className="block text-[12px] text-szary">Webhook: {u.stripe_webhook_url}</span> : null}
        </p>
        <ol className="m-0 flex flex-col gap-1 pl-5 text-sm text-szary">
          <li>
            W Stripe: Developers → API keys → <b>Secret key</b> (na start tryb testowy: <code>sk_test_…</code>).
          </li>
          <li>Wklej klucz poniżej – aplikacja zapisze go w sejfie Supabase i sama zarejestruje webhook. Klucza nie widać potem nigdzie.</li>
          <li>
            Metody płatności (karta, Apple Pay, Google Pay, BLIK, Przelewy24) włączasz w Stripe: Settings → Payment methods.
          </li>
        </ol>
        <FormularzAkcji akcja={polaczStripe} przycisk={stripeOk ? "Zmień klucz" : "Połącz"} className="flex flex-col gap-2">
          <input name="klucz" type="password" autoComplete="off" className="pole font-mono" placeholder="sk_test_…" required />
        </FormularzAkcji>
        {stripeOk && <RozlaczStripe />}
      </section>

      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Faktury – Fakturowo.pl</h2>
        <p className="m-0 text-sm">
          Status klucza: {fakturowoOk ? <b className="text-ok">zapisany</b> : <b className="text-szary">brak</b>}. Klucz API (api_id) i adres API
          znajdziesz w Fakturowo: Konto → API. Faktura powstaje przyciskiem „FV” przy należności; do KSeF wysyłasz ją w Fakturowo.
        </p>
        <FormularzAkcji zachowaj akcja={zapiszFakturowo} przycisk="Zapisz" className="grid gap-2 sm:grid-cols-2">
          <input name="api_id" type="password" autoComplete="off" className="pole font-mono sm:col-span-2" placeholder={fakturowoOk ? "klucz zapisany – wpisz, aby zmienić" : "api_id"} />
          <input name="url" className="pole sm:col-span-2" placeholder="https://www.fakturowo.pl/api" defaultValue={u.fakturowo_url ?? ""} />
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Dokument</span>
            <select name="rodzaj" className="pole" defaultValue={String(u.fakturowo_rodzaj ?? 0)}>
              <option value="0">Faktura VAT</option>
              <option value="13">Faktura VAT (metoda kasowa)</option>
              <option value="6">Rachunek</option>
              <option value="12">Faktura uproszczona</option>
            </select>
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Stawka VAT</span>
            <select name="vat" className="pole" defaultValue={u.fakturowo_vat ?? "23"}>
              {["23", "8", "5", "0", "zw", "np"].map((v) => (
                <option key={v} value={v}>
                  {v === "zw" ? "zw (zwolniony)" : v === "np" ? "np (nie podlega)" : `${v}%`}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-0.5 sm:col-span-2">
            <span className="etykieta">Termin płatności za pakiet (dni od 1. dnia miesiąca)</span>
            <input name="dni" className="pole w-24" inputMode="numeric" defaultValue={u.dni_na_zaplate ?? 0} />
          </label>
          <label className="flex flex-col gap-0.5 sm:col-span-2">
            <span className="etykieta">Termin płatności za trening 1/1 (dni od treningu)</span>
            <input name="dni_1na1" className="pole w-24" inputMode="numeric" defaultValue={u.dni_na_zaplate_1na1 ?? 7} />
          </label>
        </FormularzAkcji>
      </section>
    </div>
  );
}
