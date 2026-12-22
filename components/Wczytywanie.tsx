/** Szkielet ekranu – pojawia się od razu po kliknięciu, zanim dojdą dane. */
export function Wczytywanie({ kafle = 2 }: { kafle?: number }) {
  return (
    <div role="status" className="flex animate-pulse flex-col gap-3">
      <span className="sr-only">Wczytuję…</span>
      <div className="h-14 rounded-lg bg-okno shadow-karta" />
      <div className="grid gap-3 lg:grid-cols-2">
        {Array.from({ length: kafle }, (_, i) => (
          <div key={i} className="h-40 rounded-lg bg-okno shadow-karta" />
        ))}
      </div>
      <div className="h-72 rounded-lg bg-okno shadow-karta" />
    </div>
  );
}
