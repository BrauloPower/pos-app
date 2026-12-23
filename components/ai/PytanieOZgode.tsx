import { zmienZgode } from "@/app/zawodnik/konto/actions";
import { ZGODY } from "@/lib/zgody";

/** Jednorazowe pytanie zawodnika o zgodę na analizę z pomocą AI. „Nie” też zapisuje odpowiedź, więc pytanie nie wraca. */
export function PytanieOZgode() {
  return (
    <section className="karta flex flex-col gap-2" aria-label={ZGODY.ai.tytul}>
      <h2 className="m-0 text-base font-bold">{ZGODY.ai.tytul}</h2>
      <p className="m-0 text-[13px] text-szary">{ZGODY.ai.tresc}</p>
      <div className="flex flex-wrap gap-2">
        {(["true", "false"] as const).map((v) => (
          <form key={v} action={zmienZgode}>
            <input type="hidden" name="typ" value="ai" />
            <input type="hidden" name="udziel" value={v} />
            <button type="submit" className="przycisk-jasny">
              {v === "true" ? "Zgadzam się" : "Nie zgadzam się"}
            </button>
          </form>
        ))}
      </div>
    </section>
  );
}
