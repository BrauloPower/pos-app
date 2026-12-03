"use client";

import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { Komunikat } from "@/components/Komunikat";
import { edytujBadanie, linkDoBadania, usunBadanie, zapiszBadanie } from "@/app/badania/actions";

export interface Badanie {
  id: string;
  title: string;
  category: string;
  test_date: string | null;
  mime: string | null;
  size_bytes: number | null;
  metrics: Record<string, string>;
  note: string | null;
  uploaded_by: string | null;
  created_at: string;
}

// Podpowiedzi nazw wartości (można wpisać dowolną)
const PODPOWIEDZI = [
  "FTP [W]",
  "LT1 [W]",
  "LT2 [W]",
  "LT1 [bpm]",
  "LT2 [bpm]",
  "VO2max [ml/kg/min]",
  "VLamax [mmol/l/s]",
  "HRmax [bpm]",
  "Masa ciała [kg]",
  "Tkanka tłuszczowa [%]",
  "Hemoglobina [g/dl]",
  "Ferrytyna [ng/ml]",
  "Witamina D [ng/ml]",
  "CK [U/l]",
];

type Wiersz = { k: string; v: string };
const doWierszy = (m: Record<string, string>): Wiersz[] => Object.entries(m ?? {}).map(([k, v]) => ({ k, v }));
const zWierszy = (w: Wiersz[]) => Object.fromEntries(w.filter((x) => x.k.trim() && x.v.trim()).map((x) => [x.k.trim(), x.v.trim()]));

function Metryki({ wiersze, zmien }: { wiersze: Wiersz[]; zmien: (w: Wiersz[]) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="etykieta">Kluczowe wartości (dla trenera i agenta AI)</span>
      {wiersze.map((w, i) => (
        <div key={i} className="flex gap-1">
          <input
            className="pole py-1.5"
            list="podpowiedzi-wartosci"
            placeholder="np. FTP [W]"
            value={w.k}
            onChange={(e) => zmien(wiersze.map((x, j) => (j === i ? { ...x, k: e.target.value } : x)))}
          />
          <input className="pole w-28 py-1.5" placeholder="wartość" value={w.v} onChange={(e) => zmien(wiersze.map((x, j) => (j === i ? { ...x, v: e.target.value } : x)))} />
          <button type="button" className="px-1 text-szary" onClick={() => zmien(wiersze.filter((_, j) => j !== i))} aria-label="Usuń wartość">
            ×
          </button>
        </div>
      ))}
      <button type="button" className="self-start text-[12px] font-bold text-glowny" onClick={() => zmien([...wiersze, { k: "", v: "" }])}>
        + wartość
      </button>
      <datalist id="podpowiedzi-wartosci">
        {PODPOWIEDZI.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
    </div>
  );
}

export function Badania({
  athleteId,
  jaId,
  trener,
  kategorie,
  pliki,
  mozeDodawac,
}: {
  athleteId: string;
  jaId: string;
  trener: boolean;
  kategorie: string[];
  pliki: Badanie[];
  mozeDodawac: boolean;
}) {
  const [nowy, setNowy] = useState(false);
  const [plik, setPlik] = useState<File | null>(null);
  const [f, setF] = useState({ title: "", category: kategorie[0] ?? "Inne", test_date: "", note: "" });
  const [wiersze, setWiersze] = useState<Wiersz[]>([]);
  const [edycja, setEdycja] = useState<string | null>(null);
  const [stan, setStan] = useState<{ ok?: string; blad?: string }>({});
  const [trwa, start] = useTransition();
  const [filtr, setFiltr] = useState("");

  const dodaj = () =>
    start(async () => {
      if (!plik) return setStan({ blad: "Wybierz plik." });
      const link = await linkDoBadania(athleteId, plik.name, plik.size);
      if (!link.path || !link.token) return setStan({ blad: link.blad ?? "Nie udało się wysłać pliku." });
      const { error } = await createClient().storage.from("pliki").uploadToSignedUrl(link.path, link.token, plik, { contentType: plik.type });
      if (error) return setStan({ blad: "Nie udało się wysłać pliku." });
      const w = await zapiszBadanie({
        athleteId,
        path: link.path,
        title: f.title || plik.name.replace(/\.[^.]+$/, ""),
        category: f.category,
        test_date: f.test_date || null,
        mime: plik.type || "application/octet-stream",
        size: plik.size,
        metrics: zWierszy(wiersze),
        note: f.note,
      });
      setStan(w);
      if (w.ok) {
        setNowy(false);
        setPlik(null);
        setF({ title: "", category: kategorie[0] ?? "Inne", test_date: "", note: "" });
        setWiersze([]);
      }
    });

  const widoczne = pliki.filter((p) => !filtr || p.category === filtr);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className="pole w-auto py-1.5" value={filtr} onChange={(e) => setFiltr(e.target.value)} aria-label="Kategoria">
          <option value="">Wszystkie kategorie</option>
          {kategorie.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        {mozeDodawac && !nowy && (
          <button type="button" className="przycisk" onClick={() => setNowy(true)}>
            + Dodaj badanie / plik
          </button>
        )}
      </div>
      {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}

      {nowy && (
        <section className="karta grid gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-0.5 sm:col-span-2">
            <span className="etykieta">Plik (PDF, zdjęcie, arkusz – do 25 MB)</span>
            <input type="file" className="pole py-1.5" accept="application/pdf,image/*,.xls,.xlsx,.csv,.doc,.docx" onChange={(e) => setPlik(e.target.files?.[0] ?? null)} />
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="etykieta">Nazwa</span>
            <input className="pole" value={f.title} placeholder={plik?.name ?? "np. Morfologia – grudzień"} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-0.5">
              <span className="etykieta">Kategoria</span>
              <select className="pole" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
                {kategorie.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="etykieta">Data badania</span>
              <input type="date" className="pole" value={f.test_date} onChange={(e) => setF({ ...f, test_date: e.target.value })} />
            </label>
          </div>
          <div className="sm:col-span-2">
            <Metryki wiersze={wiersze} zmien={setWiersze} />
          </div>
          <label className="flex flex-col gap-0.5 sm:col-span-2">
            <span className="etykieta">Notatka</span>
            <textarea className="pole min-h-14" value={f.note} maxLength={2000} onChange={(e) => setF({ ...f, note: e.target.value })} />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button type="button" className="przycisk" disabled={trwa || !plik} onClick={dodaj}>
              {trwa ? "Wysyłam…" : "Zapisz"}
            </button>
            <button type="button" className="przycisk-jasny" onClick={() => setNowy(false)}>
              Anuluj
            </button>
          </div>
        </section>
      )}

      {widoczne.length === 0 && <p className="m-0 text-sm text-szary">Brak badań i plików.</p>}
      <ul className="m-0 grid list-none gap-2 p-0 lg:grid-cols-2">
        {widoczne.map((p) =>
          edycja === p.id ? (
            <EdycjaBadania key={p.id} p={p} kategorie={kategorie} zamknij={() => setEdycja(null)} />
          ) : (
            <li key={p.id} className="flex flex-col gap-1 rounded-lg border border-ramka bg-white p-2.5">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <a href={`/api/plik/badanie/${p.id}`} target="_blank" rel="noreferrer" className="font-bold">
                  {p.title}
                </a>
                <span className="znaczek bg-blekit text-glowny">{p.category}</span>
                <span className="text-[12px] text-szary">
                  {p.test_date ? new Date(p.test_date + "T12:00:00").toLocaleDateString("pl-PL") : ""}
                  {p.size_bytes ? ` · ${(p.size_bytes / 1024 / 1024).toLocaleString("pl-PL", { maximumFractionDigits: 1 })} MB` : ""}
                </span>
                <span className="ml-auto flex gap-2 text-[12px] font-bold">
                  <a href={`/api/plik/badanie/${p.id}?pobierz`} className="text-glowny">
                    pobierz
                  </a>
                  {(trener || p.uploaded_by === jaId) && (
                    <>
                      <button type="button" className="text-glowny" onClick={() => setEdycja(p.id)}>
                        edytuj
                      </button>
                      <button
                        type="button"
                        className="text-ostrzezenie"
                        disabled={trwa}
                        onClick={() => confirm(`Usunąć „${p.title}”?`) && start(async () => setStan(await usunBadanie(p.id)))}
                      >
                        usuń
                      </button>
                    </>
                  )}
                </span>
              </div>
              {Object.keys(p.metrics ?? {}).length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {Object.entries(p.metrics).map(([k, v]) => (
                    <span key={k} className="rounded bg-tlo px-1.5 py-0.5 font-mono text-[12px]">
                      {k}: <b>{v}</b>
                    </span>
                  ))}
                </div>
              )}
              {p.note && <p className="m-0 text-[13px] whitespace-pre-line text-szary">{p.note}</p>}
            </li>
          )
        )}
      </ul>
    </div>
  );
}

function EdycjaBadania({ p, kategorie, zamknij }: { p: Badanie; kategorie: string[]; zamknij: () => void }) {
  const [f, setF] = useState({ title: p.title, category: p.category, test_date: p.test_date ?? "", note: p.note ?? "" });
  const [wiersze, setWiersze] = useState<Wiersz[]>(doWierszy(p.metrics));
  const [stan, setStan] = useState<{ ok?: string; blad?: string }>({});
  const [trwa, start] = useTransition();
  return (
    <li className="flex flex-col gap-2 rounded-lg border-2 border-glowny bg-white p-2.5">
      <input className="pole font-bold" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <div className="grid grid-cols-2 gap-2">
        <select className="pole" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
          {Array.from(new Set([...kategorie, p.category])).map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <input type="date" className="pole" value={f.test_date} onChange={(e) => setF({ ...f, test_date: e.target.value })} />
      </div>
      <Metryki wiersze={wiersze} zmien={setWiersze} />
      <textarea className="pole min-h-14" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Notatka" />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="przycisk"
          disabled={trwa}
          onClick={() =>
            start(async () => {
              const w = await edytujBadanie(p.id, { ...f, test_date: f.test_date || null, metrics: zWierszy(wiersze) });
              setStan(w);
              if (w.ok) zamknij();
            })
          }
        >
          Zapisz
        </button>
        <button type="button" className="przycisk-jasny" onClick={zamknij}>
          Anuluj
        </button>
        {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
      </div>
    </li>
  );
}
