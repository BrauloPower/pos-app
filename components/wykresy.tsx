// Wykresy w stylu C z makiety: proste SVG, bez zewnętrznych bibliotek.

// Barwy sprawdzone na ciemnym tle okna (#0F2940): kontrast i rozróżnialność przy zaburzeniach widzenia barw.
const KOLOR = {
  akcent: "#17A9DB",
  akcentCiemny: "#17A9DB",
  atrament: "var(--color-atrament)",
  szary: "var(--color-szary)",
  linia: "var(--color-linia)",
  os: "var(--color-ramka)",
  pomarancz: "#D9822B",
  roz: "#E0559B",
  czerwien: "#F0567A",
  blekit: "rgb(23 169 219 / 0.28)",
  pozaPlanem: "rgb(217 130 43 / 0.32)",
};

export function Sparkline({ wartosci, szer = 90, wys = 24, kolor = KOLOR.akcentCiemny }: { wartosci: (number | null)[]; szer?: number; wys?: number; kolor?: string }) {
  const ok = wartosci.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] !== null);
  if (ok.length < 2) return <span className="text-xs text-szary">—</span>;
  const min = Math.min(...ok.map((p) => p[1]));
  const max = Math.max(...ok.map((p) => p[1]));
  const n = wartosci.length - 1 || 1;
  const pkt = ok.map(([i, v]) => `${((i / n) * szer).toFixed(1)},${(wys - 2 - ((v - min) / (max - min || 1)) * (wys - 4)).toFixed(1)}`).join(" ");
  return (
    <svg width={szer} height={wys} viewBox={`0 0 ${szer} ${wys}`} aria-hidden="true">
      <polyline points={pkt} fill="none" stroke={kolor} strokeWidth="2" />
    </svg>
  );
}

/** Słupki: wykonane (wypełnione) i plan (kreska). */
export function SlupkiPlanWykonanie({
  dane,
  wys = 140,
  opis,
}: {
  dane: { etykieta: string; wyk: number | null; plan: number | null; dzis?: boolean }[];
  wys?: number;
  opis: string;
}) {
  const szer = 320;
  const max = Math.max(1, ...dane.flatMap((d) => [d.wyk ?? 0, d.plan ?? 0]));
  const krok = szer / dane.length;
  const y = (v: number) => wys - 20 - (v / max) * (wys - 34);
  return (
    <svg viewBox={`0 0 ${szer} ${wys}`} role="img" aria-label={opis} className="mx-auto block h-auto w-full max-w-[640px]">
      <line x1="0" y1={wys - 20} x2={szer} y2={wys - 20} stroke={KOLOR.os} />
      {dane.map((d, i) => {
        const x = i * krok + krok * 0.2;
        const w = krok * 0.6;
        return (
          <g key={i}>
            {d.wyk ? <rect x={x} y={y(d.wyk)} width={w} height={wys - 20 - y(d.wyk)} rx="3" fill={d.dzis ? "#7DD3F7" : KOLOR.akcent} /> : null}
            {d.plan ? <line x1={x - 3} x2={x + w + 3} y1={y(d.plan)} y2={y(d.plan)} stroke={KOLOR.atrament} strokeWidth="2" strokeDasharray="4 3" /> : null}
            <text x={x + w / 2} y={wys - 6} textAnchor="middle" fontSize="10" fill={KOLOR.szary} fontFamily="var(--font-sans)">
              {d.etykieta}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function LegendaPlanWykonanie() {
  return (
    <div className="flex gap-4 text-xs text-szary">
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-[3px] bg-akcent" />
        Wykonane
      </span>
      <span className="flex items-center gap-1.5">
        <span className="w-3.5 border-t-[1.5px] border-dashed border-atrament" />
        Plan
      </span>
    </div>
  );
}

/** Przebieg treningu: moc/tempo i tętno w czasie, z pasmami celu z planu. */
export function WykresPrzebiegu({
  czasy,
  glowna,
  tetno,
  pasma,
  etykietaGlownej,
  odwroconaOs = false,
}: {
  czasy: (number | null)[];
  glowna: (number | null)[] | null;
  tetno: (number | null)[] | null;
  pasma: { od: number; do: number; x0: number; x1: number; ok: boolean | null }[];
  etykietaGlownej: string;
  odwroconaOs?: boolean;
}) {
  const szer = 720;
  const wys = 220;
  const t = czasy.map((v, i) => v ?? i * 5);
  const tMax = Math.max(...t, 1);
  const x = (s: number) => (s / tMax) * szer;

  const linia = (seria: (number | null)[] | null, min: number, max: number, odwr = false) => {
    if (!seria) return "";
    const zakres = max - min || 1;
    let d = "";
    let wLinii = false;
    seria.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) {
        wLinii = false;
        return;
      }
      const yy = odwr ? 10 + ((v - min) / zakres) * (wys - 30) : wys - 20 - ((v - min) / zakres) * (wys - 30);
      d += `${wLinii ? "L" : "M"}${x(t[i]).toFixed(1)},${yy.toFixed(1)}`;
      wLinii = true;
    });
    return d;
  };

  const wartGl = (glowna ?? []).filter((v): v is number => v !== null && v > 0);
  const wartP = pasma.flatMap((p) => [p.od, p.do]);
  const minG = Math.min(...wartGl, ...wartP, Infinity);
  const maxG = Math.max(...wartGl, ...wartP, 0);
  const wartHr = (tetno ?? []).filter((v): v is number => v !== null && v > 0);
  const minH = Math.min(...wartHr, 200);
  const maxH = Math.max(...wartHr, 100);
  const yG = (v: number) =>
    odwroconaOs ? 10 + ((v - minG) / (maxG - minG || 1)) * (wys - 30) : wys - 20 - ((v - minG) / (maxG - minG || 1)) * (wys - 30);

  const minuty = Math.ceil(tMax / 60);
  const co = minuty > 120 ? 30 : minuty > 60 ? 15 : minuty > 20 ? 10 : 5;

  return (
    <figure className="m-0 flex flex-col gap-2">
      <svg viewBox={`0 0 ${szer} ${wys}`} role="img" aria-label={`Przebieg treningu: ${etykietaGlownej} i tętno w czasie, na tle zakresów z planu`} className="block h-auto w-full">
        {pasma.map((p, i) => {
          const y1 = yG(p.do);
          const y2 = yG(p.od);
          return (
            <rect
              key={i}
              x={x(p.x0)}
              width={Math.max(1, x(p.x1) - x(p.x0))}
              y={Math.min(y1, y2)}
              height={Math.max(2, Math.abs(y2 - y1))}
              fill={p.ok === false ? KOLOR.pozaPlanem : KOLOR.blekit}
              opacity="0.9"
            />
          );
        })}
        {Array.from({ length: Math.floor(minuty / co) + 1 }, (_, i) => i * co * 60).map((s) => (
          <g key={s}>
            <line x1={x(s)} x2={x(s)} y1="0" y2={wys - 20} stroke={KOLOR.linia} />
            <text x={x(s) + 2} y={wys - 6} fontSize="10" fill={KOLOR.szary} fontFamily="var(--font-sans)">
              {s / 60}′
            </text>
          </g>
        ))}
        {glowna && Number.isFinite(minG) ? <path d={linia(glowna, minG, maxG, odwroconaOs)} fill="none" stroke={KOLOR.akcentCiemny} strokeWidth="1.5" /> : null}
        {tetno ? <path d={linia(tetno, minH, maxH)} fill="none" stroke={KOLOR.czerwien} strokeWidth="1.2" opacity="0.75" /> : null}
      </svg>
      <figcaption className="flex flex-wrap gap-4 text-xs text-szary">
        {glowna ? (
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-akcent-ciemny" />
            {etykietaGlownej}
          </span>
        ) : null}
        {tetno ? (
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-[#F0567A]" />
            Tętno
          </span>
        ) : null}
        {pasma.length ? (
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 bg-[rgb(23_169_219/0.45)]" />
            Zakres z planu
            <span className="ml-2 size-2.5 bg-[rgb(217_130_43/0.5)]" />
            Interwał poniżej progu
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}

/** Pasek czasu w strefach (Z1…Z7). */
export function PasekStref({ sekundy, opis }: { sekundy: number[]; opis: string }) {
  const suma = sekundy.reduce((a, b) => a + b, 0);
  if (!suma) return <span className="text-xs text-szary">brak danych</span>;
  const kolory = ["#CDEBFA", "#8FD6F3", "#4FBFE9", "#17A9DB", "#0E7FB8", "#D9822B", "#F0567A"];
  return (
    <div className="flex flex-col gap-1.5">
      <div role="img" aria-label={opis} className="flex h-4 overflow-hidden rounded-full">
        {sekundy.map((s, i) => (s ? <span key={i} style={{ width: `${(s / suma) * 100}%`, background: kolory[i] ?? "#6F8AA0" }} /> : null))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-szary">
        {sekundy.map((s, i) =>
          s ? (
            <span key={i}>
              Z{i + 1} {Math.round((s / suma) * 100)}%
            </span>
          ) : null
        )}
      </div>
    </div>
  );
}

/** Forma: CTL, ATL i TSB w czasie (PMC). */
export function WykresPMC({ punkty }: { punkty: { dzien: string; ctl: number | null; atl: number | null }[] }) {
  const szer = 720;
  const wys = 180;
  const ok = punkty.filter((p) => p.ctl !== null || p.atl !== null);
  if (ok.length < 2) return <p className="m-0 text-sm text-szary">Za mało danych do wykresu formy.</p>;
  const tsb = punkty.map((p) => (p.ctl !== null && p.atl !== null ? p.ctl - p.atl : null));
  const wszystkie = [...punkty.flatMap((p) => [p.ctl ?? 0, p.atl ?? 0]), ...tsb.map((v) => v ?? 0)];
  const min = Math.min(...wszystkie, 0);
  const max = Math.max(...wszystkie, 10);
  const x = (i: number) => (i / (punkty.length - 1)) * szer;
  const y = (v: number) => wys - 20 - ((v - min) / (max - min || 1)) * (wys - 30);
  const sciezka = (vals: (number | null)[]) =>
    vals.map((v, i) => (v === null ? "" : `${i === 0 || vals[i - 1] === null ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)).join("");
  return (
    <figure className="m-0 flex flex-col gap-2">
      <svg viewBox={`0 0 ${szer} ${wys}`} role="img" aria-label="Wykres formy: fitness (CTL), zmęczenie (ATL) i forma (TSB)" className="block h-auto w-full">
        <line x1="0" x2={szer} y1={y(0)} y2={y(0)} stroke={KOLOR.os} />
        <path d={sciezka(tsb)} fill="none" stroke={KOLOR.pomarancz} strokeWidth="1.5" strokeDasharray="4 3" />
        <path d={sciezka(punkty.map((p) => p.atl))} fill="none" stroke={KOLOR.roz} strokeWidth="1.5" />
        <path d={sciezka(punkty.map((p) => p.ctl))} fill="none" stroke={KOLOR.akcentCiemny} strokeWidth="2.5" />
      </svg>
      <figcaption className="flex flex-wrap gap-4 text-xs text-szary">
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-akcent-ciemny" />
          Fitness (CTL)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-[#E0559B]" />
          Zmęczenie (ATL)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed border-[#D9822B]" />
          Forma (TSB)
        </span>
      </figcaption>
    </figure>
  );
}
