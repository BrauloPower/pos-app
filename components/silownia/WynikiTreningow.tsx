import { dataPL } from "@/lib/daty";
import { pelnaNazwa } from "@/lib/silownia/cwiczenia";
import { skrotSerii, type WynikTreningu } from "@/lib/silownia/wyniki";
import { skrotOceny, zlaSesja } from "@/lib/silownia/ocena";
import { OcenaZawodnika, RozmowaTrenera } from "./UwagiZawodnikow";
import type { CwiczenieNaLiscie } from "./WyborCwiczenia";

/** Wszystkie treningi zawodnika z tego programu, od najnowszego. */
export function WynikiTreningow({ treningi, sesje, nazwy }: { treningi: WynikTreningu[]; sesje: Map<string, string>; nazwy: Map<string, CwiczenieNaLiscie> }) {
  const nazwa = (id: string) => {
    const c = nazwy.get(id);
    return c ? pelnaNazwa(c) : "Ćwiczenie";
  };
  return (
    <section id="wyniki" className="karta flex scroll-mt-20 flex-col gap-2" aria-label="Wykonane treningi">
      <h2 className="naglowek">Wykonane treningi</h2>
      {!treningi.length && <p className="m-0 text-sm text-szary">Zawodnik nie zaczął jeszcze żadnej sesji z tego programu.</p>}
      {treningi.map((t, i) => {
        const serie = t.pozycje.reduce((s, p) => s + p.serie.length, 0);
        return (
          <details key={t.id} open={i === 0 || t.czeka} className="rounded-md bg-tlo px-3 py-2">
            <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <b>
                {sesje.get(t.sesja) ?? "Usunięta sesja"} · tydzień {t.tydzien}
              </b>
              <span className="text-szary">
                {dataPL(t.dzien)} · serie: {serie}
              </span>
              {skrotOceny(t.ocena) && <span className={zlaSesja(t.ocena) ? "font-bold text-ostrzezenie" : "text-szary"}>{skrotOceny(t.ocena)}</span>}
              {t.czeka && <span className="znaczek bg-ostrzezenie-tlo text-ostrzezenie">uwaga bez odpowiedzi</span>}
              {t.status !== "zakonczony" && <span className="znaczek bg-panel text-szary">{t.status === "w_trakcie" ? "niezakończony" : "pominięty"}</span>}
            </summary>
            <ul className="m-0 mt-2 grid list-none gap-x-6 gap-y-1.5 p-0 text-[13px] md:grid-cols-2">
              {t.pozycje.map((p) => {
                const zamiana = p.serie.find((s) => s.cw !== p.cw);
                return (
                  <li key={p.wiersz + p.cw} className="flex flex-col">
                    <span className="font-semibold">{nazwa(p.cw)}</span>
                    <span className="font-mono">{skrotSerii(p.serie)}</span>
                    {zamiana && <span className="text-[12px] text-szary">zamienione na: {nazwa(zamiana.cw)}</span>}
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex flex-col gap-2.5 border-t border-linia pt-3">
              <OcenaZawodnika ocena={t.ocena} />
              <RozmowaTrenera wpis={t.id} odpowiedzi={t.odpowiedzi} czeka={t.czeka} />
            </div>
          </details>
        );
      })}
    </section>
  );
}
