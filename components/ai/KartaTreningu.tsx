import { ListaCwiczen } from "@/components/plan/ListaCwiczen";
import { Schodki } from "@/components/plan/Schodki";
import type { PropozycjaTreningu } from "@/lib/ai/typy";
import { czas } from "@/lib/format-sport";
import { opisKroku, oszacujZTempa, SPORTY } from "@/lib/plan/kroki";
import { progiDla, type ProgiSportow } from "@/lib/plan/progi";

/** Trening zaproponowany przez agenta: wykres, kroki w wartościach zawodnika, opis i uzasadnienie. */
export function KartaTreningu({ t, progi, otworz }: { t: PropozycjaTreningu; progi: ProgiSportow | null; otworz: (t: PropozycjaTreningu) => void }) {
  const pr = progiDla(progi, t.sport);
  const zTempa = oszacujZTempa(t.steps, pr.tempo);
  const sek = zTempa?.sekundy ?? t.duration_secs;
  const tss = zTempa?.tss ?? t.tss_est;
  return (
    <article className="flex flex-col gap-2 rounded-lg border border-ramka bg-tlo p-3 text-[13px]" aria-label={`Propozycja treningu: ${t.name}`}>
      <div className="flex flex-col">
        <b className="text-[15px] leading-tight">{t.name}</b>
        <span className="text-[12px] text-szary">
          {[SPORTY.find((s) => s.kod === t.sport)?.nazwa, sek ? czas(sek) : null, tss ? `${tss} TSS` : null].filter(Boolean).join(" · ")}
        </span>
      </div>
      {t.steps.length > 0 && (
        <>
          <Schodki kroki={t.steps} sport={t.sport} className="h-14 w-full" />
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[12px]">
            {t.steps.map((e, i) =>
              e.typ === "blok" ? (
                <li key={i} className="flex gap-1.5">
                  <b className="shrink-0">{e.powtorzenia}×</b>
                  <span className="flex flex-col">
                    {e.kroki.map((k, j) => (
                      <span key={j}>{opisKroku(k, pr, t.sport)}</span>
                    ))}
                  </span>
                </li>
              ) : (
                <li key={i}>{opisKroku(e, pr, t.sport)}</li>
              )
            )}
          </ul>
        </>
      )}
      {t.exercises.length > 0 && <ListaCwiczen lista={t.exercises} />}
      <p className="m-0 whitespace-pre-line">{t.description}</p>
      {t.uzasadnienie && (
        <p className="m-0 text-szary">
          <b className="text-atrament">Dlaczego tak: </b>
          {t.uzasadnienie}
        </p>
      )}
      {t.zrodla.length > 0 && <p className="m-0 text-[12px] text-szary">Źródła: {t.zrodla.join("; ")}</p>}
      <button type="button" className="przycisk min-h-9 self-start px-4" onClick={() => otworz(t)}>
        Otwórz w edytorze
      </button>
    </article>
  );
}
