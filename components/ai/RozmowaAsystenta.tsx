"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { wyslijDoTrenera } from "@/app/zawodnik/asystent/actions";
import type { WiadomoscAI } from "@/lib/ai/typy";
import { TekstAI } from "./TekstAI";
import { zdarzenia } from "./zdarzenia";

export const PYTANIA_ZAWODNIKA = ["Znajdź mój najlepszy trening", "Jaki był mój najdłuższy trening?", "Trening mi wypadł. Co teraz?", "Po co jest mój następny trening?"];

export function RozmowaAsystenta({ sesjaPoczatkowa, poczatkowe, szkic }: { sesjaPoczatkowa: string | null; poczatkowe: WiadomoscAI[]; szkic: string }) {
  const [wiadomosci, setWiadomosci] = useState(poczatkowe);
  const [tekst, setTekst] = useState(szkic);
  const [praca, setPraca] = useState<string | null>(null);
  const [blad, setBlad] = useState("");
  const sesja = useRef(sesjaPoczatkowa);
  const przerwij = useRef<AbortController | null>(null);
  const koniec = useRef<HTMLDivElement>(null);
  useEffect(() => () => przerwij.current?.abort(), []);
  const ile = wiadomosci.length;
  useEffect(() => {
    if (ile) koniec.current?.scrollIntoView({ block: "end" });
  }, [ile, praca]);

  const wyslij = async (tresc: string) => {
    const pytanie = tresc.trim();
    if (!pytanie || praca !== null) return;
    sesja.current ??= crypto.randomUUID();
    setBlad("");
    setTekst("");
    setPraca("Sprawdzam…");
    const idOdp = `o${Date.now()}`;
    setWiadomosci((w) => [...w, { id: `p${Date.now()}`, role: "user", content: pytanie, extra: {} }, { id: idOdp, role: "assistant", content: "", extra: {} }]);
    const zmien = (f: (w: WiadomoscAI) => WiadomoscAI) => setWiadomosci((l) => l.map((x) => (x.id === idOdp ? f(x) : x)));
    let cokolwiek = false;
    let skonczone = false;
    const niepowodzenie = (powod: string) => {
      setBlad(powod);
      if (cokolwiek) return;
      setTekst(pytanie);
      setWiadomosci((l) => l.slice(0, -2));
    };
    const ster = new AbortController();
    przerwij.current = ster;
    try {
      const r = await fetch("/api/ai/asystent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tekst: pytanie, sesja: sesja.current }), signal: ster.signal });
      if (!r.ok || !r.body) return niepowodzenie(((await r.json().catch(() => null)) as { blad?: string } | null)?.blad ?? "Asystent nie odpowiada. Spróbuj ponownie.");
      for await (const z of zdarzenia(r)) {
        if (z.t === "stan") setPraca(z.v);
        else if (z.t === "koniec") skonczone = true;
        else if (z.t === "blad") {
          skonczone = true;
          niepowodzenie(z.v);
        } else if (z.t === "tekst") {
          cokolwiek = true;
          zmien((w) => ({ ...w, content: w.content + z.v }));
        } else if (z.t === "wiadomosc") {
          cokolwiek = true;
          zmien((w) => ({ ...w, extra: { ...w.extra, wiadomosci: [...(w.extra.wiadomosci ?? []), z.v] } }));
        }
      }
      if (!skonczone) niepowodzenie("Połączenie zostało przerwane. Odpowiedź może być niepełna.");
    } catch (e) {
      if ((e as Error).name !== "AbortError") niepowodzenie("Brak połączenia. Spróbuj ponownie.");
    } finally {
      setPraca(null);
    }
  };

  return (
    <section className="karta flex flex-col gap-3">
      <p className="m-0 text-[12px] text-szary">Asystent AI Twojego trenera. Może się mylić. Twoje pytania są analizowane przez asystenta i trenera, żeby lepiej dopasować treningi. W ważnych sprawach pisz do trenera na <Link href="/zawodnik/czat" className="font-semibold">czacie</Link>.</p>
      <div className="flex flex-col gap-3" aria-live="polite" aria-busy={praca !== null}>
        {wiadomosci.map((w) =>
          w.role === "user" ? (
            <div key={w.id} className="ml-8 self-end rounded-2xl rounded-br-md bg-blekit px-3 py-2 text-[13px] whitespace-pre-line [overflow-wrap:anywhere]">{w.content}</div>
          ) : (
            <div key={w.id} className="flex flex-col gap-2 text-[13px]">
              {w.content && <TekstAI tekst={w.content} raport="/zawodnik/raport?a=" />}
              {(w.extra.wiadomosci ?? []).map((t, i) => (
                <SzkicDoTrenera key={i} tresc={t} zHistorii={typeof w.id === "number"} />
              ))}
            </div>
          )
        )}
        {praca && <p className="m-0 animate-pulse text-[13px] text-szary" role="status">{praca}</p>}
      </div>
      {blad && <p role="alert" className="m-0 text-[13px] font-semibold text-ostrzezenie">{blad}</p>}
      {ile === 0 && (
        <div className="flex flex-wrap gap-1.5">
          {PYTANIA_ZAWODNIKA.map((p) => (
            <button key={p} type="button" className="min-h-8 cursor-pointer rounded-full border border-ramka bg-tlo px-3 text-left text-[12px] font-semibold hover:border-glowny" disabled={praca !== null} onClick={() => void wyslij(p)}>{p}</button>
          ))}
        </div>
      )}
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void wyslij(tekst); }}>
        <textarea
          className="pole max-h-40 min-h-11 flex-1 resize-none [field-sizing:content]"
          value={tekst}
          maxLength={2000}
          placeholder="Zapytaj o swoje treningi…"
          aria-label="Pytanie do asystenta"
          onChange={(e) => setTekst(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void wyslij(tekst);
            }
          }}
        />
        <button type="submit" className="przycisk px-4" disabled={praca !== null || !tekst.trim()}>Wyślij</button>
      </form>
      {ile > 0 && praca === null && (
        <button type="button" className="min-h-7 cursor-pointer self-start text-[12px] font-bold text-glowny" onClick={() => { setWiadomosci([]); sesja.current = null; setBlad(""); }}>+ Nowy temat</button>
      )}
      <div ref={koniec} className="scroll-mb-28" />
    </section>
  );
}

/** Szkic wiadomości: zawodnik poprawia i sam wysyła. Szkice z historii są tylko do odczytu, żeby nie wysłać ich drugi raz. */
function SzkicDoTrenera({ tresc, zHistorii }: { tresc: string; zHistorii: boolean }) {
  const [t, setT] = useState(tresc);
  const [stan, setStan] = useState<{ rozmowa?: string; blad?: string }>({});
  const [trwa, start] = useTransition();
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-ramka bg-tlo p-2.5">
      <span className="text-[12px] font-semibold text-szary">Wiadomość do trenera</span>
      {zHistorii || stan.rozmowa ? (
        <span className="whitespace-pre-line [overflow-wrap:anywhere]">{t}</span>
      ) : (
        <textarea className="pole min-h-20" value={t} maxLength={1500} aria-label="Wiadomość do trenera" onChange={(e) => setT(e.target.value)} />
      )}
      {stan.rozmowa ? (
        <span className="font-semibold text-ok" role="status">Wysłano. <Link href={`/zawodnik/czat?r=${stan.rozmowa}`}>Otwórz czat</Link></span>
      ) : (
        !zHistorii && <button type="button" className="przycisk self-start px-4" disabled={trwa || !t.trim()} onClick={() => start(async () => setStan(await wyslijDoTrenera(t)))}>{trwa ? "Wysyłam…" : "Wyślij do trenera"}</button>
      )}
      {stan.blad && <span role="alert" className="font-semibold text-ostrzezenie">{stan.blad}</span>}
    </div>
  );
}
