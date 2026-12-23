"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { wczytajRozmowe, type StanRozmowy } from "@/app/trener/agent/actions";
import type { PropozycjaTreningu, Tryb, WiadomoscAI, Zdarzenie } from "@/lib/ai/typy";
import type { ProgiSportow } from "@/lib/plan/progi";
import { KartaTreningu } from "./KartaTreningu";
import { TekstAI } from "./TekstAI";
import { WpisPamieciKarta } from "./WpisPamieciKarta";

const nowaSesja = () => crypto.randomUUID();

/** Rozmowa z agentem. Historia zostaje w bazie; „Nowy temat” zaczyna od czysta, a starsze rozmowy agent może przeszukać. */
export function Rozmowa({
  zawodnikId,
  tryb,
  podpowiedzi,
  zacheta,
  otworzTrening,
  progi,
  className = "",
}: {
  zawodnikId: string | null;
  tryb: Tryb;
  podpowiedzi: { etykieta: string; tekst: string }[];
  zacheta: string;
  otworzTrening: (t: PropozycjaTreningu) => void;
  progi?: ProgiSportow | null;
  className?: string;
}) {
  const [stan, setStan] = useState<StanRozmowy | null>(null);
  const [wiadomosci, setWiadomosci] = useState<WiadomoscAI[]>([]);
  const [sesja, setSesja] = useState("");
  const [tekst, setTekst] = useState("");
  const [praca, setPraca] = useState<string | null>(null);
  const [blad, setBlad] = useState("");
  const okno = useRef<HTMLDivElement>(null);
  const przerwij = useRef<AbortController | null>(null);

  useEffect(() => {
    let aktualne = true;
    setStan(null);
    wczytajRozmowe(zawodnikId, tryb).then(
      (s) => {
        if (!aktualne) return;
        setStan(s);
        setWiadomosci(s.wiadomosci);
        setSesja(s.sesja ?? nowaSesja());
      },
      () => aktualne && setBlad("Nie udało się wczytać rozmowy. Odśwież stronę.")
    );
    return () => {
      aktualne = false;
      przerwij.current?.abort();
    };
  }, [zawodnikId, tryb]);

  // Przewijamy samo okno rozmowy, nie całą stronę; nie wyrywamy trenera, gdy czyta wyżej
  const naDole = useRef(true);
  useEffect(() => {
    const el = okno.current;
    if (el && naDole.current) el.scrollTop = el.scrollHeight;
  }, [wiadomosci, praca]);

  const bezZgody = !!stan && !stan.zgoda;
  // Trening z opisu da się zrobić bez danych zawodnika – wtedy w % progu
  const zawodnikDlaAgenta = bezZgody ? null : zawodnikId;
  const mozna = !!stan?.polaczony && (!bezZgody || tryb === "trening");

  const wyslij = useCallback(
    async (tresc: string) => {
      const pytanie = tresc.trim();
      if (!pytanie || praca !== null || !sesja) return;
      setBlad("");
      setTekst("");
      setPraca("Analizuję…");
      naDole.current = true;
      const idOdp = `o${Date.now()}`;
      setWiadomosci((w) => [...w, { id: `p${Date.now()}`, role: "user", content: pytanie, extra: {} }, { id: idOdp, role: "assistant", content: "", extra: {} }]);
      const zmien = (f: (w: WiadomoscAI) => WiadomoscAI) => setWiadomosci((l) => l.map((x) => (x.id === idOdp ? f(x) : x)));
      const cofnij = (powod: string) => {
        setBlad(powod);
        setTekst(pytanie);
        setWiadomosci((l) => l.slice(0, -2));
      };
      const ster = new AbortController();
      przerwij.current = ster;
      let cokolwiek = false;
      try {
        const r = await fetch("/api/ai/rozmowa", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tekst: pytanie, zawodnik: zawodnikDlaAgenta, sesja, tryb }),
          signal: ster.signal,
        });
        if (!r.ok || !r.body) {
          const d = (await r.json().catch(() => null)) as { blad?: string } | null;
          return cofnij(d?.blad ?? "Agent nie odpowiada. Spróbuj ponownie.");
        }
        const czytnik = r.body.pipeThrough(new TextDecoderStream()).getReader();
        let bufor = "";
        let skonczone = false;
        for (;;) {
          const { done, value } = await czytnik.read();
          bufor += value ?? "";
          const linie = bufor.split("\n");
          bufor = linie.pop() ?? "";
          for (const l of linie) {
            if (!l) continue;
            const z = JSON.parse(l) as Zdarzenie;
            if (z.t === "stan") setPraca(z.v);
            else if (z.t === "koniec") skonczone = true;
            else if (z.t === "blad") {
              skonczone = true;
              if (cokolwiek) setBlad(z.v);
              else return cofnij(z.v);
            } else {
              cokolwiek = true;
              if (z.t === "tekst") zmien((w) => ({ ...w, content: w.content + z.v }));
              if (z.t === "trening") zmien((w) => ({ ...w, extra: { ...w.extra, treningi: [...(w.extra.treningi ?? []), z.v] } }));
              if (z.t === "pamiec") zmien((w) => ({ ...w, extra: { ...w.extra, pamiec: [...(w.extra.pamiec ?? []).filter((p) => p.id !== z.v.id), z.v] } }));
            }
          }
          if (done) break;
        }
        if (!skonczone) setBlad("Połączenie zostało przerwane. Ta odpowiedź może być niepełna.");
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        if (cokolwiek) setBlad("Połączenie zostało przerwane. Ta odpowiedź może być niepełna.");
        else cofnij("Brak połączenia. Spróbuj ponownie.");
      } finally {
        setPraca(null);
      }
    },
    [praca, sesja, tryb, zawodnikDlaAgenta]
  );

  if (!stan) return <p className={`m-0 text-[13px] text-szary ${className}`} role={blad ? "alert" : "status"}>{blad || "Wczytuję rozmowę…"}</p>;

  return (
    <div className={`flex min-h-0 flex-col gap-2 ${className}`}>
      {!stan.polaczony && (
        <p className="m-0 rounded-lg bg-blekit p-3 text-[13px]">
          Agent nie jest jeszcze połączony z modelem AI. <Link href="/trener/agent?widok=polaczenie" className="font-bold">Połącz go tutaj</Link>.
        </p>
      )}
      {stan.polaczony && bezZgody && (
        <p className="m-0 rounded-lg bg-ostrzezenie-tlo p-3 text-[13px]">
          {tryb === "trening"
            ? "Ten zawodnik nie wyraził zgody na AI. Agent rozpisze trening w % progu, bez jego danych."
            : "Ten zawodnik nie wyraził zgody na analizę z pomocą AI. Może to zrobić w swojej aplikacji: Konto → Prywatność i zgody."}
        </p>
      )}

      <div
        ref={okno}
        onScroll={(e) => {
          const el = e.currentTarget;
          naDole.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex min-h-24 flex-1 flex-col gap-3 overflow-y-auto"
        aria-live="polite"
        aria-busy={praca !== null}
      >
        {wiadomosci.length === 0 && mozna && <p className="m-0 text-[13px] text-szary">{zacheta}</p>}
        {wiadomosci.map((w) =>
          w.role === "user" ? (
            <div key={w.id} className="ml-8 self-end rounded-2xl rounded-br-md bg-blekit px-3 py-2 text-[13px] whitespace-pre-line [overflow-wrap:anywhere]">
              {w.content}
            </div>
          ) : (
            <div key={w.id} className="flex flex-col gap-2 text-[13px]">
              {w.content && <TekstAI tekst={w.content} />}
              {(w.extra.treningi ?? []).map((t, i) => (
                <KartaTreningu key={i} t={t} progi={progi ?? stan.progi} otworz={otworzTrening} />
              ))}
              {(w.extra.pamiec ?? []).map((p) => (
                <WpisPamieciKarta key={p.id + p.content} wpis={p} podpis={p.athlete_id ? "Pamięć o zawodniku" : "Zasada ogólna"} />
              ))}
            </div>
          )
        )}
        {praca && <p className="m-0 animate-pulse text-[13px] text-szary" role="status">{praca}</p>}
      </div>

      {blad && <p role="alert" className="m-0 text-[13px] font-semibold text-ostrzezenie">{blad}</p>}
      {mozna && (
        <>
          {wiadomosci.length === 0 && (
            <div className="flex flex-wrap gap-1.5">
              {podpowiedzi.map((p) => (
                <button key={p.etykieta} type="button" className="min-h-8 cursor-pointer rounded-full border border-ramka bg-tlo px-3 text-left text-[12px] font-semibold hover:border-glowny" disabled={praca !== null} onClick={() => wyslij(p.tekst)}>
                  {p.etykieta}
                </button>
              ))}
            </div>
          )}
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void wyslij(tekst);
            }}
          >
            <textarea
              className="pole max-h-40 min-h-11 flex-1 resize-none [field-sizing:content]"
              value={tekst}
              maxLength={8000}
              placeholder={tryb === "trening" ? "Opisz trening…" : "Zapytaj lub napisz, co ma zapamiętać…"}
              aria-label="Wiadomość do agenta"
              onChange={(e) => setTekst(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void wyslij(tekst);
                }
              }}
            />
            <button type="submit" className="przycisk px-4" disabled={praca !== null || !tekst.trim()}>
              Wyślij
            </button>
          </form>
          {wiadomosci.length > 0 && praca === null && (
            <button
              type="button"
              className="min-h-7 cursor-pointer self-start text-[12px] font-bold text-glowny"
              onClick={() => {
                setWiadomosci([]);
                setSesja(nowaSesja());
                setBlad("");
              }}
            >
              + Nowy temat
            </button>
          )}
        </>
      )}
    </div>
  );
}
