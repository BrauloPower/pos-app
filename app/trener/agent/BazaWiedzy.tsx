"use client";

import { useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { liczbaPL } from "@/lib/format-sport";
import { dodajDokument, usunDokument, zmienDokument, type Stan } from "./actions";

export interface Dokument {
  id: string;
  title: string;
  source: string | null;
  kind: "trener" | "nauka";
  active: boolean;
  chars: number;
}

/** Tekst z pliku wyciągamy w przeglądarce, więc sam plik nigdzie nie jest wysyłany. */
async function tekstZPliku(plik: File): Promise<string> {
  if (plik.size > 40 * 1024 * 1024) throw new Error("Plik jest za duży (limit 40 MB).");
  if (/\.pdf$/i.test(plik.name) || plik.type === "application/pdf") {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(await plik.arrayBuffer())), { mergePages: false });
    return (text as string[]).join("\n\n");
  }
  if (/\.(txt|md|csv)$/i.test(plik.name) || plik.type.startsWith("text/")) return plik.text();
  throw new Error("Obsługiwane pliki: PDF, TXT i MD. Z Worda zapisz dokument jako PDF.");
}

export function BazaWiedzy({ dokumenty }: { dokumenty: Dokument[] }) {
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [kind, setKind] = useState("nauka");
  const [tekst, setTekst] = useState("");
  const [stan, setStan] = useState<Stan>({});
  const [czyta, setCzyta] = useState(false);
  const [trwa, start] = useTransition();
  const akcja = (f: () => Promise<Stan>, potem?: () => void) =>
    start(async () => {
      const w = await f();
      setStan(w);
      if (w.ok) potem?.();
    });

  const wczytaj = async (plik: File | undefined) => {
    if (!plik) return;
    setStan({});
    setCzyta(true);
    try {
      const t = (await tekstZPliku(plik)).trim();
      if (t.length < 50) throw new Error("W tym pliku nie ma tekstu do odczytania. To pewnie skan – trzeba go najpierw rozpoznać (OCR).");
      setTekst(t);
      if (!title) setTitle(plik.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 200));
    } catch (e) {
      setStan({ blad: e instanceof Error && /[ąćęłńóśźż]|limit/i.test(e.message) ? e.message : "Nie udało się odczytać tego pliku." });
    } finally {
      setCzyta(false);
    }
  };

  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Dodaj dokument</h2>
        <p className="m-0 text-[13px] text-szary">Asystent powołuje się na badania tylko z tej bazy. Dodawaj materiały, z których wolno Ci korzystać.</p>
        <label className="flex flex-col gap-0.5">
          <span className="etykieta">Plik PDF, TXT lub MD</span>
          <input type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" className="pole" disabled={czyta} onChange={(e) => { void wczytaj(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {czyta && <span role="status" className="text-[13px] text-szary">Czytam plik…</span>}
        <label className="flex flex-col gap-0.5">
          <span className="etykieta">Tytuł</span>
          <input className="pole" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="etykieta">Źródło (autorzy, rok, czasopismo lub link)</span>
          <input className="pole" value={source} maxLength={500} onChange={(e) => setSource(e.target.value)} />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="etykieta">Rodzaj</span>
          <select className="pole" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="nauka">Badanie, artykuł, książka</option>
            <option value="trener">Moja metodyka (ważniejsza)</option>
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="etykieta">Treść{tekst ? ` – ${liczbaPL(tekst.length)} znaków` : " (z pliku albo wklejona)"}</span>
          <textarea className="pole min-h-40" value={tekst} onChange={(e) => setTekst(e.target.value)} />
        </label>
        <button
          type="button"
          className="przycisk self-start"
          disabled={trwa || czyta || !title.trim() || !tekst.trim()}
          onClick={() => akcja(() => dodajDokument({ title, source, kind, tekst }), () => { setTitle(""); setSource(""); setTekst(""); })}
        >
          {trwa ? "Zapisuję…" : "Dodaj do bazy"}
        </button>
        {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
        {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
      </section>
      <section className="karta flex flex-col gap-2">
        <h2 className="naglowek">Dokumenty ({dokumenty.length})</h2>
        {dokumenty.length === 0 && <p className="m-0 text-[13px] text-szary">Baza jest pusta. Do tego czasu asystent opiera się na Twoich zasadach, danych zawodnika i wiedzy ogólnej.</p>}
        {dokumenty.map((d) => (
          <div key={d.id} className={`flex flex-col gap-1 rounded-lg border border-ramka bg-tlo p-2.5 text-[13px] ${d.active ? "" : "opacity-60"}`}>
            <b className="[overflow-wrap:anywhere]">{d.title}</b>
            <span className="text-[12px] text-szary [overflow-wrap:anywhere]">{[d.kind === "trener" ? "moja metodyka" : "nauka", d.source, `${liczbaPL(d.chars)} znaków`, d.active ? null : "wyłączony"].filter(Boolean).join(" · ")}</span>
            <div className="flex gap-4">
              <button type="button" className="min-h-7 cursor-pointer text-[12px] font-bold text-glowny" disabled={trwa} onClick={() => akcja(() => zmienDokument(d.id, !d.active))}>{d.active ? "wyłącz" : "włącz"}</button>
              <button type="button" className="min-h-7 cursor-pointer text-[12px] font-bold text-ostrzezenie" disabled={trwa} onClick={() => confirm(`Usunąć „${d.title}” z bazy wiedzy?`) && akcja(() => usunDokument(d.id))}>usuń</button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
