// Notatka tygodniowa zawodnika – podgląd dla trenera głównego.

export const SAMOPOCZUCIE = ["", "bardzo źle", "słabo", "przeciętnie", "dobrze", "bardzo dobrze"];

export interface Notatka {
  week_start: string;
  wellbeing: number;
  wellbeing_text: string | null;
  realization_text: string | null;
  next_week_tags: string[] | null;
  next_week_text: string | null;
  submitted_at: string;
}

export function NotatkaPodglad({ notatka, tytul }: { notatka: Notatka | null; tytul: string }) {
  if (!notatka) {
    return (
      <section className="karta flex flex-col gap-1">
        <span className="etykieta">{tytul}</span>
        <p className="m-0 text-sm text-szary">Brak notatki.</p>
      </section>
    );
  }
  return (
    <section className="karta flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="etykieta">{tytul}</span>
        <span className="znaczek bg-blekit text-glowny">
          samopoczucie {notatka.wellbeing}/5 · {SAMOPOCZUCIE[notatka.wellbeing]}
        </span>
      </div>
      {notatka.wellbeing_text && <p className="m-0 text-sm">{notatka.wellbeing_text}</p>}
      {notatka.realization_text && (
        <p className="m-0 text-sm">
          <b>Realizacja: </b>
          {notatka.realization_text}
        </p>
      )}
      {(notatka.next_week_tags?.length || notatka.next_week_text) && (
        <p className="m-0 text-sm">
          <b>Kolejny tydzień: </b>
          {notatka.next_week_tags?.map((t) => (
            <span key={t} className="znaczek mr-1 bg-tlo text-atrament">
              {t}
            </span>
          ))}
          {notatka.next_week_text}
        </p>
      )}
    </section>
  );
}
