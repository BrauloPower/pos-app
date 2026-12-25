import { zmienZgode } from "@/app/zawodnik/konto/actions";
import { ZGODY } from "@/lib/zgody";

/**
 * Prośba o potwierdzenie nowej treści zgody na dane o zdrowiu. Niczego nie blokuje:
 * poprzednia zgoda obowiązuje w swoim zakresie, dopóki zawodnik jej nie wycofa.
 */
export function NowaZgodaZdrowie({ wstep = "Potwierdź nową treść." }: { wstep?: string }) {
  return (
    <section className="karta flex flex-col gap-3" aria-label="Zmiana treści zgody">
      <h2 className="naglowek">Zmieniła się treść zgody</h2>
      <p className="m-0 text-sm">Doszło jedno zdanie: oceny i uwagi z siłowni zobaczy też Twój trener motoryczny. {wstep}</p>
      <p className="m-0 text-xs leading-relaxed text-szary">{ZGODY.health_data.tresc}</p>
      <form action={zmienZgode}>
        <input type="hidden" name="typ" value="health_data" />
        <input type="hidden" name="udziel" value="true" />
        <button type="submit" className="przycisk">
          Potwierdzam zgodę
        </button>
      </form>
    </section>
  );
}
