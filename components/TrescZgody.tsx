import { ZGODY } from "@/lib/zgody";
import type { TypZgody } from "@/lib/types";

/** Korzyści (jeśli są) i zdanie, na które ktoś się zgadza. */
export function TrescZgody({ typ }: { typ: TypZgody }) {
  const { korzysci, tresc } = ZGODY[typ];
  return (
    <>
      {korzysci && (
        <span className="flex flex-col gap-1 text-[13px] text-atrament">
          {korzysci.map((k) => (
            <span key={k} className="flex gap-2">
              <span aria-hidden="true" className="font-bold text-akcent">
                ✓
              </span>
              {k}
            </span>
          ))}
        </span>
      )}
      <span className="text-xs leading-relaxed text-szary">{tresc}</span>
    </>
  );
}

/** Rozwijane „Czytaj więcej”. Osobno, bo w formularzu startowym nie może leżeć w etykiecie pola wyboru. */
export function SzczegolyZgody({ typ }: { typ: TypZgody }) {
  const { szczegoly } = ZGODY[typ];
  if (!szczegoly) return null;
  return (
    <details className="text-xs text-szary">
      <summary className="cursor-pointer font-semibold">Czytaj więcej</summary>
      <p className="m-0 mt-1.5 leading-relaxed">{szczegoly}</p>
    </details>
  );
}
