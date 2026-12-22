import type { Analiza, Poziom, Zalecenie } from "@/lib/plan/analiza";

const KOLOR_ZALECENIA: Record<Zalecenie, string> = { odpoczynek: "#E5484D", mniej: "#F08A2C", utrzymaj: "#17B7EC", wiecej: "#2DB37A", "brak-danych": "#8CA3B5" };
const KOLOR_POZIOMU: Record<Poziom, string> = { alarm: "#E5484D", uwaga: "#F08A2C", ok: "#2DB37A" };
const NAZWA_POZIOMU: Record<Poziom, string> = { alarm: "Alarm", uwaga: "Uwaga", ok: "W normie" };

/** Przycisk w pasku kalendarza: zalecenie widać bez otwierania okna. */
const SKROT_ZALECENIA: Record<Analiza["zalecenie"], string> = { odpoczynek: "odpoczynek", mniej: "mniej", utrzymaj: "utrzymaj", wiecej: "więcej", "brak-danych": "brak danych" };

export function PrzyciskAnalizy({ analiza, otwarty, przelacz }: { analiza: Analiza; otwarty: boolean; przelacz: () => void }) {
  return (
    <button type="button" aria-expanded={otwarty} title={`${analiza.tytul}. ${analiza.uzasadnienie}`} className={`min-h-8 gap-1.5 px-2.5 ${otwarty ? "przycisk" : "przycisk-jasny"}`} onClick={przelacz}>
      <span className="inline-block size-2.5 rounded-full" style={{ background: KOLOR_ZALECENIA[analiza.zalecenie] }} aria-hidden="true" />
      Analiza: {SKROT_ZALECENIA[analiza.zalecenie]}
    </button>
  );
}

/** Okno obok kalendarza: co mówią liczby z ostatnich tygodni i propozycja na kolejny. */
export function PanelAnalizy({ analiza, nazwa, zamknij }: { analiza: Analiza; nazwa: string; zamknij: () => void }) {
  return (
    <aside className="karta flex w-full shrink-0 flex-col gap-3 overflow-y-auto p-3 lg:h-(--kal) lg:w-80" aria-label={`Analiza: ${nazwa}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col">
          <h2 className="m-0 text-base font-bold">Analiza zawodnika</h2>
          <span className="text-[12px] text-szary">{nazwa} · 7 tygodni, strefy z 3 miesięcy</span>
        </div>
        <button type="button" className="px-1 text-lg leading-none text-szary" onClick={zamknij} aria-label="Zamknij analizę">
          ×
        </button>
      </div>

      <div className="flex flex-col gap-1 rounded-lg border-l-4 bg-tlo p-3" style={{ borderColor: KOLOR_ZALECENIA[analiza.zalecenie] }}>
        <b className="text-[17px] leading-tight">{analiza.tytul}</b>
        <span className="text-[13px]">{analiza.uzasadnienie}</span>
        {analiza.tss && (
          <span className="text-[13px] text-szary">
            Propozycja na kolejny tydzień (wg średniej z 4 tygodni):{" "}
            <b className="text-atrament">
              {analiza.tss.od}–{analiza.tss.do} TSS
            </b>
          </span>
        )}
      </div>

      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {analiza.sygnaly.map((s) => (
          <li key={s.tytul} className="flex gap-2 text-[13px]">
            <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: KOLOR_POZIOMU[s.poziom] }} role="img" aria-label={NAZWA_POZIOMU[s.poziom]} />
            <span className="flex min-w-0 flex-col">
              <b className={s.poziom === "ok" ? "font-semibold" : "font-bold"}>{s.tytul}</b>
              <span className="text-[12px] text-szary">{s.liczby}</span>
            </span>
          </li>
        ))}
      </ul>

      {analiza.braki.length > 0 && <p className="m-0 text-[12px] text-szary">Brakuje danych: {analiza.braki.join(", ")}.</p>}
      <p className="m-0 mt-auto text-[11px] text-szary">Wyliczone stałymi regułami z danych zawodnika. To podpowiedź dla trenera, nie diagnoza.</p>
    </aside>
  );
}
