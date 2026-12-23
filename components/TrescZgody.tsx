import { ZGODY } from "@/lib/zgody";
import type { TypZgody } from "@/lib/types";

/** Krótka lista korzyści (nie każda zgoda ją ma). */
export function KorzysciZgody({ typ }: { typ: TypZgody }) {
  const { korzysci } = ZGODY[typ];
  if (!korzysci) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px]">
      {korzysci.map((k) => (
        <li key={k} className="flex gap-2">
          <span aria-hidden="true" className="font-bold text-akcent">
            ✓
          </span>
          {k}
        </li>
      ))}
    </ul>
  );
}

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
