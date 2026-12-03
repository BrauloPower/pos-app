"use client";

import { useActionState, useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import {
  synchronizujTeraz,
  wczytajZawodnikowIntervals,
  zapiszPowiazania,
  type StanParowania,
  type StanSynchronizacji,
} from "./intervals-actions";

type ZawodnikApp = { id: string; nazwa: string; email: string; iid: string | null; iname: string | null; ostatnio: string | null; blad: string | null };

export function KartaIntervals({
  skonfigurowane,
  zawodnicy,
  ostatniaSynchronizacja,
}: {
  skonfigurowane: boolean;
  zawodnicy: ZawodnikApp[];
  ostatniaSynchronizacja: string | null;
}) {
  const [parowanie, setParowanie] = useState<StanParowania>({});
  const [wczytuje, start] = useTransition();
  const [sync, akcjaSync, synchronizuje] = useActionState<StanSynchronizacji>(synchronizujTeraz, {});

  const opcje = parowanie.zawodnicyIntervals ?? [];
  const nazwy = Object.fromEntries(opcje.map((o) => [o.id, o.name]));

  if (!skonfigurowane) {
    return (
      <Komunikat rodzaj="info">
        Brak klucza API. Dopisz do .env.local linię INTERVALS_API_KEY=… (intervals.icu › Settings › Developer Settings) i
        uruchom aplikację ponownie.
      </Komunikat>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="przycisk" disabled={wczytuje} onClick={() => start(async () => setParowanie(await wczytajZawodnikowIntervals()))}>
          {wczytuje ? "Wczytuję…" : "Wczytaj zawodników z intervals.icu"}
        </button>
        <form action={akcjaSync}>
          <button type="submit" className="przycisk-akcent" disabled={synchronizuje}>
            {synchronizuje ? "Synchronizuję… (do kilku minut)" : "Synchronizuj teraz"}
          </button>
        </form>
        <span className="text-xs text-szary">
          Ostatnia synchronizacja: {ostatniaSynchronizacja ? new Date(ostatniaSynchronizacja).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" }) : "jeszcze nie było"}
        </span>
      </div>

      {parowanie.blad && <Komunikat rodzaj="blad">{parowanie.blad}</Komunikat>}
      {parowanie.trener && (
        <Komunikat rodzaj="ok">
          Połączono jako {parowanie.trener}. Zawodników, którzy przyjęli Cię jako trenera: {opcje.length}.
        </Komunikat>
      )}
      {sync.blad && <Komunikat rodzaj="blad">{sync.blad}</Komunikat>}
      {sync.wynik && (
        <Komunikat rodzaj={sync.wynik.bledy.length ? "blad" : "ok"}>
          {sync.wynik.polaczeni ? `Automatycznie połączeni (ten sam e-mail): ${sync.wynik.polaczeni}. ` : ""}
          Zawodnicy: {sync.wynik.zawodnicy}, treningi: {sync.wynik.aktywnosci}, przeanalizowane: {sync.wynik.przeanalizowane}, nowe alerty:{" "}
          {sync.wynik.alerty}, zapytania do API: {sync.wynik.zapytania}
          {sync.wynik.bledy.length ? ` · błędy: ${sync.wynik.bledy.join("; ")}` : ""}
        </Komunikat>
      )}

      <form action={zapiszPowiazania} className="flex flex-col gap-3">
        <input type="hidden" name="nazwy" value={JSON.stringify(nazwy)} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="text-left font-mono text-[11px] tracking-[0.06em] text-szary">
                <th className="border-b border-atrament p-2 font-medium">ZAWODNIK W APLIKACJI</th>
                <th className="border-b border-atrament p-2 font-medium">KONTO INTERVALS.ICU</th>
                <th className="border-b border-atrament p-2 font-medium">STATUS</th>
              </tr>
            </thead>
            <tbody>
              {zawodnicy.map((z) => {
                const domyslne = parowanie.propozycje?.[z.id] ?? z.iid ?? "";
                return (
                  <tr key={z.id} className="border-b border-linia">
                    <td className="p-2">
                      <span className="font-bold">{z.nazwa}</span>
                      <span className="block text-xs text-szary">{z.email}</span>
                    </td>
                    <td className="p-2">
                      {opcje.length ? (
                        <select key={domyslne} name={`iid:${z.id}`} defaultValue={domyslne} className="pole py-2">
                          <option value="">— nie połączono —</option>
                          {z.iid && !opcje.some((o) => o.id === z.iid) ? <option value={z.iid}>{z.iname ?? z.iid}</option> : null}
                          {opcje.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name} ({o.id})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-szary">{z.iid ? `${z.iname ?? ""} (${z.iid})` : "—"}</span>
                      )}
                    </td>
                    <td className="p-2 text-xs">
                      {z.blad ? (
                        <span className="font-semibold text-ostrzezenie">{z.blad}</span>
                      ) : z.iid ? (
                        <span className="font-semibold text-ok">
                          połączono{z.ostatnio ? ` · ${new Date(z.ostatnio).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "short" })}` : ""}
                        </span>
                      ) : parowanie.propozycje?.[z.id] ? (
                        <span className="font-semibold text-ostrzezenie">znaleziony po imieniu i nazwisku – sprawdź i kliknij „Zapisz powiązania”</span>
                      ) : (
                        <span className="text-szary">czeka na zaproszenie w intervals.icu</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {opcje.length > 0 && (
          <button type="submit" className="przycisk self-start">
            Zapisz powiązania
          </button>
        )}
      </form>
    </div>
  );
}
