import { parsujCwiczenia, tekstCwiczen } from "@/lib/plan/cwiczenia";
import { celeSportu, NAZWA_CELU, oszacujZTempa, parsujKroki, podsumuj, SPORTY, SPORTY_Z_KROKAMI, type Element, type RodzajCelu } from "@/lib/plan/kroki";
import { jednostkaCelu, progCelu, progiDla, zakresWartosci, type ProgiSportow } from "@/lib/plan/progi";
import { czas } from "@/lib/format-sport";
import type { PropozycjaTreningu } from "./typy";

// Trening od agenta przychodzi jako dane narzędzia. Sprawdzamy go dokładnie i przy błędzie odsyłamy
// konkretną uwagę, żeby agent go poprawił – do trenera trafia tylko trening, który da się zapisać.

const liczba = { type: "number" } as const;
const tekst = { type: "string" } as const;

export const SCHEMAT_TRENINGU = {
  type: "object" as const,
  properties: {
    nazwa: { ...tekst, description: "Krótka nazwa treningu, np. „5×4 min VO2max”" },
    sport: { type: "string", enum: SPORTY.map((s) => s.kod), description: SPORTY.map((s) => `${s.kod} = ${s.nazwa}`).join(", ") },
    dzien: { ...tekst, description: "Dzień RRRR-MM-DD, tylko gdy trener planuje na konkretny dzień" },
    opis: {
      ...tekst,
      description:
        "Opis dla zawodnika po polsku, do 2500 znaków: cel treningu, jak go wykonać i odczuwać, oraz wszystko, czego nie widać na wykresie (technika, pozycja, teren, jedzenie i picie, na co uważać, kiedy skrócić lub przerwać). Bez imion. Nie zaczynaj wierszy od myślnika.",
    },
    kroki: {
      type: "array",
      description: "Bloki w kolejności wykonania. Pojedynczy krok to blok z powtorzenia = 1. Obowiązkowe dla roweru, biegu i pływania; dla siłowni i jogi puste.",
      items: {
        type: "object",
        properties: {
          powtorzenia: { ...liczba, description: "1–50" },
          kroki: {
            type: "array",
            items: {
              type: "object",
              properties: {
                czas_s: { ...liczba, description: "Czas w sekundach (podaj czas albo dystans)" },
                dystans_m: { ...liczba, description: "Dystans w metrach (podaj czas albo dystans)" },
                cel: { type: "string", enum: ["power", "hr", "pace"], description: "power = % FTP, hr = % tętna progowego, pace = % prędkości progowej (więcej = szybciej)" },
                od: { ...liczba, description: "Dolna granica w % progu" },
                do: { ...liczba, description: "Górna granica w % progu; przy rampie wartość końcowa" },
                rampa: { type: "boolean", description: "true = płynna zmiana od → do" },
                kadencja_od: liczba,
                kadencja_do: liczba,
                opis: { ...tekst, description: "Wskazówka do kroku, do 80 znaków" },
              },
              required: ["cel", "od", "do"],
            },
          },
        },
        required: ["powtorzenia", "kroki"],
      },
    },
    cwiczenia: {
      type: "array",
      description: "Tylko siłownia i joga. Wiersz z samą nazwą to nagłówek części.",
      items: {
        type: "object",
        properties: { nazwa: tekst, serie: tekst, powt: tekst, ciezar: tekst, przerwa: tekst, uwagi: tekst },
        required: ["nazwa"],
      },
    },
    czas_min: { ...liczba, description: "Łączny czas w minutach, gdy nie wynika z kroków (siłownia, joga, narty)" },
    tss: { ...liczba, description: "Szacowany TSS, gdy nie wynika z kroków" },
    uzasadnienie: { ...tekst, description: "Dla trenera: dlaczego taki trening ma sens fizjologiczny u tej osoby i teraz (2–4 zdania)" },
    zrodla: { type: "array", items: tekst, description: "Źródła: tytuły z bazy wiedzy, zasady trenera, dane zawodnika. Bez źródła w bazie wpisz „wiedza ogólna modelu, bez źródła w bazie”." },
  },
  required: ["nazwa", "sport", "opis", "kroki", "uzasadnienie", "zrodla"],
};

const obiekt = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const tablica = (x: unknown) => (Array.isArray(x) ? x : []);
const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const t = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
/** intervals.icu czyta wiersze od „-” jako kroki, więc w opisie zamieniamy je na kropki. */
const opisBezKrokow = (s: string) => s.replace(/^[ \t]*[-–*][ \t]+/gm, "• ");

export function sprawdzTrening(wejscie: unknown): { trening: PropozycjaTreningu } | { bledy: string[] } {
  const o = obiekt(wejscie);
  const bledy: string[] = [];
  const nazwa = t(o.nazwa, 120);
  const sport = String(o.sport ?? "");
  const opis = opisBezKrokow(t(o.opis, 4000));
  if (!nazwa) bledy.push("Brak nazwy.");
  if (!SPORTY.some((s) => s.kod === sport)) bledy.push(`Nieznany sport „${sport}”.`);
  if (!opis) bledy.push("Brak opisu dla zawodnika.");

  const dozwolone = celeSportu(sport);
  const steps: Element[] = [];
  tablica(o.kroki).forEach((b, i) => {
    const blok = obiekt(b);
    const gdzie = `blok ${i + 1}`;
    const reps = n(blok.powtorzenia) ?? 1;
    if (!Number.isInteger(reps) || reps < 1 || reps > 50) bledy.push(`${gdzie}: powtórzenia muszą być od 1 do 50.`);
    const lista = tablica(blok.kroki);
    if (!lista.length) bledy.push(`${gdzie}: brak kroków.`);
    const kroki = lista.map((x, j) => {
      const k = obiekt(x);
      const tu = `${gdzie}, krok ${j + 1}`;
      const [s, m, od, doo] = [n(k.czas_s), n(k.dystans_m), n(k.od), n(k.do)];
      if (!(s && s > 0) && !(m && m > 0)) bledy.push(`${tu}: podaj czas_s albo dystans_m.`);
      if (s && (s < 5 || s > 36000)) bledy.push(`${tu}: czas poza zakresem 5 s – 10 h.`);
      if (!dozwolone.includes(k.cel as RodzajCelu)) bledy.push(`${tu}: w tym sporcie cel może być: ${dozwolone.join(", ")}.`);
      const max = k.cel === "hr" ? 125 : k.cel === "pace" ? 160 : 250;
      if (od === null || doo === null || od < 20 || doo < 20 || od > max || doo > max) bledy.push(`${tu}: granice celu muszą być w % progu, od 20 do ${max}.`);
      return {
        typ: "krok",
        czas: s,
        dystans: s ? null : m,
        cel: { rodzaj: k.cel, od, do: doo },
        rampa: k.rampa === true,
        kadencja: n(k.kadencja_od) || n(k.kadencja_do) ? { od: n(k.kadencja_od) ?? n(k.kadencja_do), do: n(k.kadencja_do) ?? n(k.kadencja_od) } : null,
        opis: t(k.opis, 80),
      };
    });
    if (!bledy.length) steps.push(...parsujKroki(reps === 1 ? kroki : [{ typ: "blok", powtorzenia: reps, kroki }]));
  });
  const exercises = parsujCwiczenia(o.cwiczenia);
  if (SPORTY_Z_KROKAMI.has(sport) && !tablica(o.kroki).length) bledy.push("Ten sport wymaga kroków z celami.");
  if (sport === "WeightTraining" && !exercises.length) bledy.push("Siłownia wymaga listy ćwiczeń.");

  const s = podsumuj(steps);
  const minuty = n(o.czas_min);
  const tss = n(o.tss);
  const bezCzasu = steps.length === 0 || s.sekundy === 0;
  const reczneSek = minuty && minuty > 0 && minuty <= 1440 ? Math.round(minuty * 60) : null;
  if (bezCzasu && !reczneSek && !s.metry) bledy.push("Podaj czas_min, bo czas nie wynika z kroków.");
  if (bledy.length) return { bledy: bledy.slice(0, 12) };

  const dzien = t(o.dzien, 10);
  return {
    trening: {
      name: nazwa,
      sport,
      description: opis,
      steps,
      exercises,
      duration_secs: bezCzasu ? reczneSek : s.sekundy,
      tss_est: bezCzasu ? (tss && tss > 0 && tss <= 1000 ? Math.round(tss) : null) : s.tss,
      day: /^\d{4}-\d{2}-\d{2}$/.test(dzien) ? dzien : null,
      uzasadnienie: t(o.uzasadnienie, 1500),
      zrodla: tablica(o.zrodla).map((x) => t(x, 200)).filter(Boolean).slice(0, 10),
    },
  };
}

/** Odpowiedź narzędzia: jak trening wygląda po przeliczeniu na progi zawodnika. */
export function podsumowanieDlaAgenta(p: PropozycjaTreningu, progi: ProgiSportow | null): string {
  const pr = progiDla(progi, p.sport);
  const krok = (k: Extract<Element, { typ: "krok" }>) => {
    const ile = k.czas ? czas(k.czas) : `${k.dystans} m`;
    if (!k.cel) return ile;
    const prog = progCelu(k.cel.rodzaj, pr);
    const wart = prog ? ` = ${zakresWartosci(k.cel.rodzaj, k.cel.od, k.cel.do, prog, p.sport)} ${jednostkaCelu(k.cel.rodzaj, p.sport)}` : "";
    return `${ile} ${k.cel.od}–${k.cel.do} ${NAZWA_CELU[k.cel.rodzaj]}${wart}`;
  };
  const wiersze = p.steps.map((e) => (e.typ === "blok" ? `${e.powtorzenia}× (${e.kroki.map(krok).join("; ")})` : krok(e)));
  const z = p.duration_secs && podsumuj(p.steps).sekundy === p.duration_secs ? null : oszacujZTempa(p.steps, pr.tempo);
  return [
    `Trening pokazano trenerowi. Czas ${czas(z?.sekundy ?? p.duration_secs)}, TSS ok. ${z?.tss ?? p.tss_est ?? "nieznany"}.`,
    ...wiersze,
    p.exercises.length ? tekstCwiczen(p.exercises) : "",
    "Jeśli czas lub obciążenie nie zgadzają się z zamysłem trenera, popraw trening i wywołaj narzędzie ponownie.",
  ].filter(Boolean).join("\n");
}
