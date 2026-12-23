"use client";

import { useState } from "react";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import { DOSTAWCY, MODELE, modelDomyslnyZawodnika, REGIONY, type Dostawca, type PolaczenieAI } from "@/lib/ai/ustawienia";
import { polaczAgenta } from "./actions";

/** Wybór dostawcy, klucz i model. Klucza nigdy nie pokazujemy z powrotem. */
export function FormularzPolaczenia({ ust }: { ust: PolaczenieAI }) {
  const [dostawca, ustaw] = useState<Dostawca>(ust.dostawca);
  const zapisany = ust.polaczony && ust.dostawca === dostawca;
  const bedrock = dostawca === "bedrock";
  return (
    <>
      <FormularzAkcji zachowaj akcja={polaczAgenta} przycisk={zapisany ? "Sprawdź i zapisz" : "Połącz"} className="flex flex-col gap-2">
        <label className="flex flex-col gap-0.5">
          <span className="etykieta">Dostawca</span>
          <select name="dostawca" className="pole" value={dostawca} onChange={(e) => ustaw(e.target.value as Dostawca)}>
            {DOSTAWCY.map((d) => (
              <option key={d.kod} value={d.kod}>{d.nazwa}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="etykieta">{bedrock ? "Klucz API Amazon Bedrock" : "Klucz API Anthropic"}</span>
          <input key={dostawca} name="klucz" type="password" autoComplete="off" className="pole" placeholder={zapisany ? "zapisany – wpisz tylko, żeby zmienić" : "wklej klucz"} required={!zapisany} />
        </label>
        {bedrock && (
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Region</span>
            <select name="region" className="pole" defaultValue={ust.region}>
              {REGIONY.map((r) => (
                <option key={r.kod} value={r.kod}>{`${r.nazwa} (${r.kod})`}</option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-0.5">
          <span className="etykieta">Model dla Ciebie</span>
          <select key={dostawca} name="model" className="pole" defaultValue={zapisany ? ust.model : undefined}>
            {MODELE.filter((m) => m.dostawca === dostawca).map((m) => (
              <option key={m.id} value={m.id}>{m.nazwa}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="etykieta">Model dla asystenta zawodników</span>
          <select key={dostawca} name="model_zawodnika" className="pole" defaultValue={zapisany ? ust.modelZawodnika : modelDomyslnyZawodnika(dostawca)}>
            {MODELE.filter((m) => m.dostawca === dostawca).map((m) => (
              <option key={m.id} value={m.id}>{m.nazwa}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="etykieta">Limit pytań jednego zawodnika na dzień</span>
          <input name="limit_zawodnika" type="number" min={1} max={200} required className="pole" defaultValue={ust.limitZawodnika} />
        </label>
        <p className="m-0 text-[12px] text-szary">Asystenta zawodników wyłączysz w Ustawieniach, w widoczności okienek.</p>
      </FormularzAkcji>
      <details className="text-[13px]" open={!zapisany}>
        <summary className="cursor-pointer font-bold text-glowny">Jak zdobyć klucz</summary>
        <ol className="mt-2 mb-0 flex flex-col gap-1.5 pl-5">
          {bedrock ? (
            <>
              <li>Załóż konto na aws.amazon.com i dodaj kartę.</li>
              <li>W prawym górnym rogu konsoli wybierz region w UE, np. Europe (Frankfurt).</li>
              <li>W Amazon Bedrock otwórz model Claude z katalogu i wyślij jedno pytanie próbne.</li>
              <li>W Bedrock otwórz „API keys” i utwórz klucz długoterminowy z datą ważności.</li>
              <li>Wklej klucz powyżej. Nie wysyłaj go nikomu, także na czacie.</li>
              <li>W AWS Budgets ustaw powiadomienie o kosztach, np. od 20 USD na miesiąc.</li>
            </>
          ) : (
            <>
              <li>
                Załóż konto firmowe w Claude Console: <a href="https://platform.claude.com" target="_blank" rel="noreferrer" className="font-semibold">platform.claude.com</a>. To osobne konto od claude.ai.
              </li>
              <li>Masz plan Max, Ultra lub Team? Na claude.ai otwórz Settings › Billing › API credits i połącz to konto. Plan daje co miesiąc środki na API.</li>
              <li>W innym razie doładuj konto w Console › Billing, np. 20 USD. Bez automatycznego doładowania nie wydasz więcej.</li>
              <li>W Console otwórz „API keys”, utwórz klucz i skopiuj go.</li>
              <li>Wklej klucz powyżej. Nie wysyłaj go nikomu, także na czacie.</li>
            </>
          )}
        </ol>
      </details>
    </>
  );
}
