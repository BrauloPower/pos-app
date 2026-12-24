import { czyNaglowek, seriePowt, type Cwiczenie } from "@/lib/plan/cwiczenia";

/** Rozpisane ćwiczenia do odczytu – tak widzi je zawodnik. `otworz` zamienia nazwy z biblioteki w przyciski (film i opis). */
export function ListaCwiczen({ lista, otworz }: { lista: Cwiczenie[]; otworz?: (id: string) => void }) {
  if (!lista.length) return null;
  let nr = 0;
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {lista.map((c, i) => {
        if (czyNaglowek(c))
          return (
            <li key={i} className="pt-2 pb-0.5 text-[12px] font-bold text-glowny first:pt-0">
              {c.nazwa}
            </li>
          );
        if (!c.nr) nr++;
        // superseria (2a, 2b): bez kreski między ćwiczeniami, z paskiem z lewej
        const superseria = /^\d+[a-z]$/.test(c.nr ?? "");
        const dalej = superseria && !c.nr!.endsWith("a");
        return (
          <li key={i} className={`grid grid-cols-[1.7rem_1fr] gap-x-1 py-1 ${dalej ? "" : "border-t border-linia first:border-t-0"} ${superseria ? "border-l-2 border-l-akcent pl-1.5" : ""}`}>
            <span className="font-mono text-[12px] text-szary">{c.nr ?? nr}</span>
            <span className="flex min-w-0 flex-col">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                {otworz && c.cw ? (
                  <button type="button" className="text-left font-bold text-glowny" onClick={() => otworz(c.cw!)}>
                    {c.nazwa}
                  </button>
                ) : (
                  <b>{c.nazwa}</b>
                )}
                <span className="font-mono text-[13px] font-bold">{seriePowt(c)}</span>
              </span>
              {(c.ciezar || c.przerwa) && (
                <span className="text-[13px] text-szary">{[c.ciezar, c.przerwa && `przerwa ${c.przerwa}`].filter(Boolean).join(" · ")}</span>
              )}
              {c.uwagi && <span className="text-[13px] text-szary">{c.uwagi}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
