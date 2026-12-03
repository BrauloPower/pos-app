"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import type { WpisListy, Wiadomosc } from "@/lib/czat";
import { linkDoZalacznika, nazwy as pobierzNazwy, oznaczPrzeczytane, wiadomosci as pobierzWiadomosci, wyslijWiadomosc } from "@/app/czat/actions";

export interface Watek {
  id: string; // '' = kanał grupy, uuid = wątek zawodnika
  nazwa: string;
  nieprzeczytane: number;
}

export interface Aktywna {
  klucz: string;
  rodzaj: "osoba" | "grupa";
  nazwa: string;
  conversationId: string;
  thread: string; // '' | uuid | 'moj'
  watki: Watek[] | null; // tylko trener w grupie
  moznaPisac: boolean;
  lista: Wiadomosc[];
  nazwy: Record<string, string>;
}

function godzina(t: string): string {
  const d = new Date(t);
  const dzis = new Date();
  const opcje: Intl.DateTimeFormatOptions =
    d.toDateString() === dzis.toDateString()
      ? { hour: "2-digit", minute: "2-digit" }
      : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };
  return d.toLocaleString("pl-PL", { ...opcje, timeZone: "Europe/Warsaw" });
}

export function Czat({ ja, baza, lista, aktywna }: { ja: { id: string; rola: string }; baza: string; lista: WpisListy[]; aktywna: Aktywna | null }) {
  const [wiad, setWiad] = useState<Wiadomosc[]>(aktywna?.lista ?? []);
  const [nazwy, setNazwy] = useState<Record<string, string>>(aktywna?.nazwy ?? {});
  const [tekst, setTekst] = useState("");
  const [plik, setPlik] = useState<File | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  const [trwa, start] = useTransition();
  const dol = useRef<HTMLDivElement>(null);
  const zawodnikWGrupie = aktywna?.rodzaj === "grupa" && aktywna.thread === "moj";

  useEffect(() => {
    setWiad(aktywna?.lista ?? []);
    setNazwy(aktywna?.nazwy ?? {});
  }, [aktywna]);

  useEffect(() => {
    dol.current?.scrollIntoView({ block: "end" });
  }, [wiad.length]);

  const przeczytane = useCallback(() => {
    if (!aktywna) return;
    const watki = aktywna.thread === "moj" ? ["", ja.id] : [aktywna.thread];
    void oznaczPrzeczytane(aktywna.conversationId, watki);
  }, [aktywna, ja.id]);

  useEffect(() => {
    przeczytane();
  }, [przeczytane]);

  // Nowe wiadomości na żywo (Supabase Realtime, filtrowane przez RLS)
  useEffect(() => {
    if (!aktywna) return;
    const supabase = createClient();
    const kanal = supabase
      .channel(`czat-${aktywna.conversationId}-${aktywna.thread}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${aktywna.conversationId}` },
        (zm) => {
          const m = zm.new as Wiadomosc;
          const pasuje =
            aktywna.thread === "moj"
              ? m.thread_athlete_id === null || m.thread_athlete_id === ja.id
              : (m.thread_athlete_id ?? "") === aktywna.thread;
          if (!pasuje) return;
          setWiad((w) => (w.some((x) => x.id === m.id) ? w : [...w, m]));
          setNazwy((n) => {
            if (!n[m.sender_id]) void pobierzNazwy([m.sender_id]).then((x) => setNazwy((s) => ({ ...s, ...x })));
            return n;
          });
          if (m.sender_id !== ja.id) przeczytane();
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(kanal);
    };
  }, [aktywna, ja.id, przeczytane]);

  const wczesniejsze = () =>
    aktywna &&
    wiad.length &&
    start(async () => {
      const { lista, nazwy: n } = await pobierzWiadomosci(aktywna.conversationId, aktywna.thread, wiad[0].created_at);
      setWiad((w) => [...lista.filter((x) => !w.some((y) => y.id === x.id)), ...w]);
      setNazwy((s) => ({ ...s, ...n }));
    });

  const wyslij = () => {
    if (!aktywna || (!tekst.trim() && !plik)) return;
    const watek = aktywna.thread === "moj" ? ja.id : aktywna.thread || null;
    start(async () => {
      setBlad(null);
      let zalacznik: { path: string; name: string; mime: string; size: number } | null = null;
      if (plik) {
        const link = await linkDoZalacznika(aktywna.conversationId, watek, plik.name, plik.size);
        if (!link.path || !link.token) return setBlad(link.blad ?? "Nie udało się wysłać pliku.");
        const { error } = await createClient().storage.from("czat").uploadToSignedUrl(link.path, link.token, plik, { contentType: plik.type });
        if (error) return setBlad("Nie udało się wysłać pliku.");
        zalacznik = { path: link.path, name: plik.name, mime: plik.type || "application/octet-stream", size: plik.size };
      }
      const w = await wyslijWiadomosc({ conversationId: aktywna.conversationId, thread: watek, body: tekst, zalacznik });
      if (w.blad || !w.wiadomosc) return setBlad(w.blad ?? "Nie udało się wysłać.");
      setTekst("");
      setPlik(null);
      setWiad((x) => (x.some((y) => y.id === w.wiadomosc!.id) ? x : [...x, w.wiadomosc!]));
    });
  };

  const href = (klucz: string, w?: string) => `${baza}?k=${encodeURIComponent(klucz)}${w !== undefined ? `&w=${w}` : ""}`;

  return (
    <div className="grid h-[calc(100dvh-150px)] min-h-[460px] grid-cols-1 gap-2 md:grid-cols-[260px_minmax(0,1fr)]">
      {/* Lista rozmów */}
      <nav aria-label="Rozmowy" className={`${aktywna ? "hidden md:flex" : "flex"} min-h-0 flex-col overflow-hidden rounded-lg bg-white shadow-[0_2px_10px_rgba(10,42,66,0.06)]`}>
        <div className="bg-atrament px-3 py-2 text-sm font-extrabold text-white">Rozmowy</div>
        <ul className="m-0 min-h-0 flex-1 list-none overflow-y-auto p-0">
          {lista.map((r) => (
            <li key={r.klucz}>
              <Link
                href={href(r.klucz)}
                className={`flex items-center gap-2 border-b border-linia px-3 py-2 text-atrament no-underline hover:bg-tlo ${aktywna?.klucz === r.klucz ? "bg-blekit" : ""}`}
              >
                <span className={`grid size-8 shrink-0 place-items-center rounded-md text-xs font-extrabold ${r.rodzaj === "grupa" ? "bg-atrament text-white" : "bg-blekit text-glowny"}`}>
                  {r.rodzaj === "grupa" ? "G" : r.nazwa.split(" ").map((x) => x[0]).slice(0, 2).join("")}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={`truncate text-sm ${r.nieprzeczytane ? "font-extrabold" : "font-semibold"}`}>{r.nazwa}</span>
                  <span className="truncate text-[11px] text-szary">{r.podpis}</span>
                </span>
                {r.nieprzeczytane > 0 && <span className="rounded bg-akcent px-1.5 text-[11px] font-extrabold text-[#04121F]">{r.nieprzeczytane}</span>}
              </Link>
            </li>
          ))}
          {lista.length === 0 && <li className="p-3 text-sm text-szary">Brak rozmów.</li>}
        </ul>
      </nav>

      {/* Rozmowa */}
      {aktywna ? (
        <section className="flex min-h-0 flex-col overflow-hidden rounded-lg bg-white shadow-[0_2px_10px_rgba(10,42,66,0.06)]">
          <div className="flex items-center gap-2 bg-atrament px-3 py-2 text-white">
            <Link href={baza} className="text-sm font-bold text-akcent no-underline md:hidden">
              ←
            </Link>
            <span className="text-sm font-extrabold">{aktywna.nazwa}</span>
            {zawodnikWGrupie && <span className="text-[11px] text-[#9FB8CC]">Twoje odpowiedzi widzi tylko trener</span>}
          </div>
          {aktywna.watki && (
            <div className="flex flex-wrap gap-1 border-b border-linia bg-tlo px-2 py-1.5">
              {aktywna.watki.map((w) => (
                <Link
                  key={w.id || "kanal"}
                  href={href(aktywna.klucz, w.id)}
                  className={`rounded px-2 py-0.5 text-[12px] font-bold no-underline ${aktywna.thread === w.id ? "bg-atrament text-white hover:text-white" : "bg-white text-atrament"}`}
                >
                  {w.nazwa}
                  {w.nieprzeczytane > 0 && <span className="ml-1 rounded bg-akcent px-1 text-[#04121F]">{w.nieprzeczytane}</span>}
                </Link>
              ))}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto bg-[#F4F8FB] px-3 py-2">
            {wiad.length >= 80 && (
              <button type="button" className="mx-auto mb-2 block text-[12px] font-bold text-glowny" onClick={wczesniejsze} disabled={trwa}>
                wcześniejsze wiadomości
              </button>
            )}
            {wiad.length === 0 && (
              <p className="m-0 py-8 text-center text-sm text-szary">
                {aktywna.thread === "" && aktywna.rodzaj === "grupa" ? "Napisz pierwszą wiadomość do całej grupy." : "Brak wiadomości."}
              </p>
            )}
            <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
              {wiad.map((m) => {
                const moja = m.sender_id === ja.id;
                const prywatna = zawodnikWGrupie && m.thread_athlete_id === ja.id;
                const obraz = m.attachment_mime?.startsWith("image/");
                return (
                  <li key={m.id} className={`flex flex-col ${moja ? "items-end" : "items-start"}`}>
                    <div className={`max-w-[85%] rounded-lg px-2.5 py-1.5 text-sm ${moja ? "bg-atrament text-white" : "border border-linia bg-white text-atrament"}`}>
                      {!moja && aktywna.rodzaj === "grupa" && <span className="block text-[11px] font-bold text-glowny">{nazwy[m.sender_id] ?? "…"}</span>}
                      {m.body && <span className="block whitespace-pre-wrap break-words">{m.body}</span>}
                      {m.attachment_path &&
                        (obraz ? (
                          <a href={`/api/plik/czat/${m.id}`} target="_blank" rel="noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={`/api/plik/czat/${m.id}`} alt={m.attachment_name ?? "zdjęcie"} className="mt-1 max-h-60 rounded" />
                          </a>
                        ) : (
                          <a href={`/api/plik/czat/${m.id}`} target="_blank" rel="noreferrer" className={`mt-1 block font-bold ${moja ? "text-akcent" : ""}`}>
                            📎 {m.attachment_name ?? "plik"}
                          </a>
                        ))}
                    </div>
                    <span className="px-1 text-[10px] text-szary">
                      {godzina(m.created_at)}
                      {prywatna ? " · tylko do trenera" : ""}
                    </span>
                  </li>
                );
              })}
            </ol>
            <div ref={dol} />
          </div>
          {aktywna.moznaPisac ? (
            <div className="flex flex-col gap-1 border-t border-linia p-2">
              {plik && (
                <span className="flex items-center gap-2 text-[12px]">
                  📎 {plik.name}
                  <button type="button" className="font-bold text-szary" onClick={() => setPlik(null)}>
                    ×
                  </button>
                </span>
              )}
              {blad && <span className="text-[12px] font-bold text-ostrzezenie">{blad}</span>}
              <div className="flex items-end gap-1.5">
                <label className="przycisk-jasny cursor-pointer px-2.5" title="Dołącz zdjęcie lub plik">
                  📎
                  <input type="file" className="sr-only" accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.fit,.csv" onChange={(e) => setPlik(e.target.files?.[0] ?? null)} />
                </label>
                <textarea
                  className="pole min-h-9 flex-1 resize-none py-2"
                  rows={1}
                  placeholder={zawodnikWGrupie ? "Odpowiedz trenerowi…" : "Napisz wiadomość…"}
                  value={tekst}
                  maxLength={4000}
                  onChange={(e) => setTekst(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      wyslij();
                    }
                  }}
                />
                <button type="button" className="przycisk" disabled={trwa || (!tekst.trim() && !plik)} onClick={wyslij}>
                  {trwa ? "…" : "Wyślij"}
                </button>
              </div>
            </div>
          ) : (
            <p className="m-0 border-t border-linia p-2 text-[12px] text-szary">W tym kanale piszą tylko trenerzy.</p>
          )}
        </section>
      ) : (
        <section className="hidden place-items-center rounded-lg bg-white text-sm text-szary md:grid">Wybierz rozmowę z listy.</section>
      )}
    </div>
  );
}
