import { KOLORY_STREF, odcinki, strefa, type Element, type Odcinek } from "@/lib/plan/kroki";

// Wykres „schodków” treningu: szerokość = czas, wysokość = % progu, kolor = strefa.

export function skalaWykresu(o: Odcinek[]): number {
  return Math.max(120, Math.ceil((Math.max(0, ...o.map((x) => Math.max(x.od, x.do))) + 10) / 10) * 10);
}

export function KsztaltOdcinka({
  o,
  x,
  w,
  h,
  skala,
  zaznaczony = false,
}: {
  o: Odcinek;
  x: number;
  w: number;
  h: number;
  skala: number;
  zaznaczony?: boolean;
}) {
  const y = (p: number) => h - (Math.min(p, skala) / skala) * h;
  const kolor = KOLORY_STREF[strefa(o.srodek, o.rodzaj) - 1];
  const odstep = w > 4 ? 0.6 : 0;
  if (o.rampa) {
    return (
      <polygon
        points={`${x},${h} ${x},${y(o.od)} ${x + w - odstep},${y(o.do)} ${x + w - odstep},${h}`}
        fill={kolor}
        opacity={zaznaczony ? 1 : 0.9}
        stroke={zaznaczony ? "#0A2A42" : "none"}
        strokeWidth={zaznaczony ? 2 : 0}
        vectorEffect="non-scaling-stroke"
      />
    );
  }
  return (
    <g>
      {o.od !== o.do && <rect x={x} y={y(o.do)} width={Math.max(0.5, w - odstep)} height={y(o.od) - y(o.do)} fill={kolor} opacity={0.35} />}
      <rect
        x={x}
        y={y(o.srodek)}
        width={Math.max(0.5, w - odstep)}
        height={h - y(o.srodek)}
        fill={kolor}
        opacity={zaznaczony ? 1 : 0.9}
        stroke={zaznaczony ? "#0A2A42" : "none"}
        strokeWidth={zaznaczony ? 2 : 0}
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

/** Statyczny miniwykres (karta w kalendarzu, plan zawodnika). */
export function Schodki({ kroki, sport, className = "h-5 w-full" }: { kroki: Element[]; sport?: string; className?: string }) {
  const o = odcinki(kroki, sport);
  if (!o.length) return null;
  const suma = o.reduce((s, x) => s + x.dlugosc, 0);
  const skala = skalaWykresu(o);
  const W = 1000;
  const H = 100;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className} aria-hidden="true">
      {o.map((x, i) => (
        <KsztaltOdcinka key={i} o={x} x={(x.start / suma) * W} w={(x.dlugosc / suma) * W} h={H} skala={skala} />
      ))}
    </svg>
  );
}
