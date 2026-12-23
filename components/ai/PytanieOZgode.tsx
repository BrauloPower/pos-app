import { zmienZgode } from "@/app/zawodnik/konto/actions";
import { TrescZgody } from "@/components/TrescZgody";
import { ZGODY } from "@/lib/zgody";

const Odpowiedz = ({ udziel, klasa, children }: { udziel: boolean; klasa: string; children: string }) => (
  <form action={zmienZgode}>
    <input type="hidden" name="typ" value="ai" />
    <input type="hidden" name="udziel" value={String(udziel)} />
    <button type="submit" className={klasa}>
      {children}
    </button>
  </form>
);

/** Pytanie zawodnika o zgodę na asystenta. Niczego nie blokuje; „Nie, dziękuję” zapisuje odmowę i pytanie nie wraca. */
export function PytanieOZgode() {
  return (
    <section className="karta flex flex-col gap-2.5" aria-label={ZGODY.ai.tytul}>
      <h2 className="m-0 text-lg font-extrabold">{ZGODY.ai.tytul}</h2>
      <TrescZgody typ="ai" />
      <div className="flex flex-wrap items-start gap-2">
        <Odpowiedz udziel klasa="przycisk">
          Zgadzam się
        </Odpowiedz>
        <details className="open:basis-full">
          <summary className="przycisk-jasny inline-flex cursor-pointer list-none [&::-webkit-details-marker]:hidden">Czytaj więcej</summary>
          <div className="mt-2.5 flex flex-col items-start gap-2.5">
            <p className="m-0 text-xs leading-relaxed text-szary">{ZGODY.ai.szczegoly}</p>
            <Odpowiedz udziel={false} klasa="przycisk-jasny">
              Nie, dziękuję
            </Odpowiedz>
          </div>
        </details>
      </div>
    </section>
  );
}
