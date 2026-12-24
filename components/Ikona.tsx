const SCIEZKI = {
  start: "M3.5 11.5 12 4.5l8.5 7M6 10v9.5h12V10M10 19.5V14h4v5.5",
  kalendarz: "M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM4 10.5h16M8.5 3.5V8M15.5 3.5V8",
  badania: "M7 3.5h7l4 4v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1ZM13.5 3.5V8H18M8.5 14.5h2l1.2-2.5 1.6 4.5 1-2h1.2",
  czat: "M4.5 5.5h15v10.5H11l-4.5 4v-4h-2Z",
  platnosci: "M4 6.5h16a.5.5 0 0 1 .5.5v10a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V7a.5.5 0 0 1 .5-.5ZM3.5 10.5h17M7 14.5h3.5",
  konto: "M12 11.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5ZM4.5 20c.6-3.6 3.6-5.5 7.5-5.5s6.900 1.900 7.500 5.500",
  zawodnicy: "M9 11a3.250 3.250 0 1 0 0-6.500A3.250 3.250 0 0 0 9 11ZM2.500 19.500c.5-3.300 3-5 6.500-5s6 1.700 6.500 5M15.500 4.900a3.250 3.250 0 0 1 0 5.900M18 14.900c2 .7 3.200 2.300 3.500 4.600",
  pulpit: "M5 19.500V12M12 19.500v-15M19 19.500V9",
  ustawienia: "M4 7.500h8M17 7.500h3M4 16.500h3M12 16.500h8M14.500 10a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM9.500 19a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z",
  agent: "M11 4.500c.7 4.300 2.200 5.800 6.500 6.500-4.300.7-5.800 2.200-6.500 6.500-.7-4.300-2.200-5.800-6.500-6.500 4.300-.7 5.800-2.200 6.500-6.500ZM18 15.500c.3 1.700.8 2.200 2.500 2.500-1.700.3-2.200.8-2.500 2.500-.3-1.700-.8-2.200-2.500-2.500 1.700-.3 2.200-.8 2.500-2.500Z",
  silownia: "M3 12h1.5M19.5 12H21M8.500 12h7M6 7.500h1.500a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1ZM16.500 7.500H18a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-1.500a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z",
} as const;

export type NazwaIkony = keyof typeof SCIEZKI;

/** Każda zakładka ma swój kolor. */
const KOLORY: Record<NazwaIkony, string> = {
  start: "#5CC8FF",
  pulpit: "#5CC8FF",
  zawodnicy: "#FF8CC6",
  kalendarz: "#4FE0A0",
  czat: "#FFD24A",
  badania: "#FF9A6B",
  platnosci: "#B49BFF",
  konto: "#B49BFF",
  ustawienia: "#A9C3D6",
  agent: "#6EE7F0",
  silownia: "#FF8A80",
};

export function Ikona({ nazwa, rozmiar = 20, kolorowa = false }: { nazwa: NazwaIkony; rozmiar?: number; kolorowa?: boolean }) {
  return (
    <svg width={rozmiar} height={rozmiar} viewBox="0 0 24 24" fill="none" stroke={kolorowa ? KOLORY[nazwa] : "currentColor"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={SCIEZKI[nazwa]} />
    </svg>
  );
}
