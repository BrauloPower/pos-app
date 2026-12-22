/** Pierścień postępu. `pct` null = pusty tor. */
export function Pierscien({
  pct,
  rozmiar = 40,
  grubosc = 4,
  kolor = "var(--color-akcent)",
  opis,
  children,
}: {
  pct: number | null;
  rozmiar?: number;
  grubosc?: number;
  kolor?: string;
  opis?: string;
  children?: React.ReactNode;
}) {
  const r = (rozmiar - grubosc) / 2;
  const obwod = 2 * Math.PI * r;
  const p = Math.min(100, Math.max(0, pct ?? 0)) / 100;
  return (
    <span
      className="relative inline-grid shrink-0 place-items-center"
      style={{ width: rozmiar, height: rozmiar }}
      role={opis ? "img" : undefined}
      aria-label={opis}
    >
      <svg width={rozmiar} height={rozmiar} viewBox={`0 0 ${rozmiar} ${rozmiar}`} aria-hidden="true" className="absolute inset-0 -rotate-90">
        <circle cx={rozmiar / 2} cy={rozmiar / 2} r={r} fill="none" stroke="var(--color-ramka)" strokeWidth={grubosc} />
        {p > 0 && (
          <circle cx={rozmiar / 2} cy={rozmiar / 2} r={r} fill="none" stroke={kolor} strokeWidth={grubosc} strokeLinecap="round" strokeDasharray={`${obwod * p} ${obwod}`} />
        )}
      </svg>
      <span className="relative" aria-hidden={opis ? true : undefined}>
        {children}
      </span>
    </span>
  );
}
