/** Ekran, który powstanie w kolejnym etapie budowy. */
export function Zaslepka({ tytul, etap, opis }: { tytul: string; etap: number; opis: string }) {
  return (
    <section className="karta flex flex-col gap-2">
      <span className="etykieta">Etap {etap}</span>
      <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">{tytul}</h1>
      <p className="m-0 max-w-prose text-sm text-szary">{opis}</p>
    </section>
  );
}
