// Realizacja planu: % czasu treningu w zakresach celu z planu.
// Przykład ze specyfikacji: cały czas w zakresie = 100%, 2% czasu poza zakresem = 98%.

import { liczba, type InterwalAktywnosci } from "./mapowanie";

type Json = Record<string, unknown>;
export type Rodzaj = "power" | "hr" | "pace";

export interface Cel {
  rodzaj: Rodzaj;
  od: number; // W, bpm lub m/s
  do: number;
}

export interface KrokPlanu {
  n: number; // numer kroku (od 1)
  sekundy: number;
  cel: Cel | null;
  roboczy: boolean; // interwał „pracy” (w powtórzeniach albo mocny)
  opis: string;
}

export interface WynikInterwalu {
  n: number;
  opis: string;
  sekundy: number;
  cel: Cel | null;
  srednia: number | null;
  w_zakresie_pct: number | null;
  roboczy: boolean;
}

export interface WynikAnalizy {
  realizacja_pct: number | null;
  interwaly_pct: number | null;
  interwaly: WynikInterwalu[];
  dopasowanie: "okrążenia" | "czas" | "brak";
}

const TOLERANCJA_POJEDYNCZEJ = 0.05; // cel bez zakresu (np. 250 W) → ±5%

/** Zakres celu z kroku planu (z rozwiązanymi wartościami `_power`, `_hr`, `_pace`). */
export function celKroku(krok: Json, ftp: number | null, lthr: number | null, progTempa: number | null): Cel | null {
  for (const rodzaj of ["power", "hr", "pace"] as const) {
    const surowy = krok[rodzaj] as Json | undefined;
    const rozw = krok[`_${rodzaj}`] as Json | undefined;
    if (!surowy && !rozw) continue;

    let od = liczba(rozw?.start);
    let doo = liczba(rozw?.end);
    const wart = liczba(rozw?.value);
    if (od === null && doo === null && wart !== null) {
      od = wart * (1 - TOLERANCJA_POJEDYNCZEJ);
      doo = wart * (1 + TOLERANCJA_POJEDYNCZEJ);
    }

    // Brak wartości rozwiązanych – przelicz z jednostek planu.
    if ((od === null || doo === null) && surowy) {
      const jedn = String(surowy.units ?? "");
      const s = liczba(surowy.start) ?? liczba(surowy.value);
      const e = liczba(surowy.end) ?? liczba(surowy.value);
      if (s !== null && e !== null) {
        const tol = liczba(surowy.start) === null ? TOLERANCJA_POJEDYNCZEJ : 0;
        const przelicz = (x: number): number | null => {
          if (rodzaj === "power") return jedn === "%ftp" && ftp ? (x / 100) * ftp : jedn === "w" || jedn === "watts" ? x : null;
          if (rodzaj === "hr") return jedn === "%lthr" && lthr ? (x / 100) * lthr : jedn === "bpm" ? x : null;
          // tempo: sekundy na km / 100 m → m/s; % progu tempa
          if (jedn === "secs/km") return 1000 / x;
          if (jedn === "secs/100m") return 100 / x;
          if (jedn === "%pace" && progTempa) return (x / 100) * progTempa;
          return null;
        };
        const a = przelicz(s);
        const b = przelicz(e);
        if (a !== null && b !== null) {
          od = Math.min(a, b) * (1 - tol);
          doo = Math.max(a, b) * (1 + tol);
        }
      }
    }
    if (od !== null && doo !== null && doo > 0) {
      // Zakres zapisany jako jedna wartość (np. 324–324 W) też dostaje tolerancję – inaczej realizacja wychodzi ok. 0%.
      if (od === doo) return { rodzaj, od: od * (1 - TOLERANCJA_POJEDYNCZEJ), do: doo * (1 + TOLERANCJA_POJEDYNCZEJ) };
      // W tempie (m/s) i przy „secs/km” kolejność może być odwrócona.
      return { rodzaj, od: Math.min(od, doo), do: Math.max(od, doo) };
    }
  }
  return null;
}

/** Rozwija kroki planu (z powtórzeniami) do płaskiej listy. */
export function krokiPlanu(doc: Json | null | undefined, ftp: number | null, lthr: number | null): KrokPlanu[] {
  if (!doc || !Array.isArray(doc.steps)) return [];
  const ftpDoc = liczba(doc.ftp) ?? ftp;
  const lthrDoc = liczba(doc.lthr) ?? lthr;
  const progTempa = liczba(doc.threshold_pace);
  const wynik: KrokPlanu[] = [];

  const dodaj = (kroki: Json[], wPowtorzeniach: boolean) => {
    for (const k of kroki) {
      if (Array.isArray(k.steps)) {
        const reps = Math.max(1, liczba(k.reps) ?? 1);
        for (let r = 0; r < reps; r++) dodaj(k.steps as Json[], wPowtorzeniach || reps > 1);
        continue;
      }
      const sek = liczba(k.duration);
      if (!sek || sek <= 0) continue;
      const cel = celKroku(k, ftpDoc, lthrDoc, progTempa);
      const mocny = cel?.rodzaj === "power" && ftpDoc ? cel.od >= 0.85 * ftpDoc : false;
      wynik.push({
        n: wynik.length + 1,
        sekundy: sek,
        cel,
        roboczy: Boolean(cel) && (wPowtorzeniach || mocny),
        opis: typeof k.text === "string" ? k.text : "",
      });
    }
  };
  dodaj(doc.steps as Json[], false);

  // W powtórzeniach „robocze” są kroki mocniejsze od sąsiednich przerw.
  for (let i = 0; i < wynik.length; i++) {
    const k = wynik[i];
    if (!k.roboczy || !k.cel) continue;
    const sasiedzi = [wynik[i - 1], wynik[i + 1]].filter((s) => s?.cel && s.cel.rodzaj === k.cel!.rodzaj);
    if (sasiedzi.some((s) => s!.cel!.od > k.cel!.od)) k.roboczy = false;
  }
  return wynik;
}

function srednia(t: number[]): number | null {
  const ok = t.filter((x) => Number.isFinite(x));
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
}

/** Wygładzanie mocy średnią kroczącą (moc chwilowa skacze). */
function wygladz(t: (number | null)[], okno: number): (number | null)[] {
  const wynik: (number | null)[] = new Array(t.length).fill(null);
  let suma = 0;
  let n = 0;
  for (let i = 0; i < t.length; i++) {
    const v = t[i];
    if (v !== null && Number.isFinite(v)) {
      suma += v;
      n++;
    }
    if (i >= okno) {
      const stara = t[i - okno];
      if (stara !== null && Number.isFinite(stara)) {
        suma -= stara;
        n--;
      }
    }
    wynik[i] = n > 0 ? suma / n : null;
  }
  return wynik;
}

function seriaDla(rodzaj: Rodzaj, przebiegi: Record<string, number[]>): (number | null)[] | null {
  if (rodzaj === "power" && przebiegi.watts?.length) return wygladz(przebiegi.watts, 5);
  if (rodzaj === "hr" && przebiegi.heartrate?.length) return przebiegi.heartrate;
  if (rodzaj === "pace" && przebiegi.velocity_smooth?.length) return przebiegi.velocity_smooth;
  return null;
}

/** Indeksy próbek „w ruchu” (bez postojów), żeby dopasować plan do czasu ruchu. */
function probkiWRuchu(przebiegi: Record<string, number[]>): number[] {
  const n = Math.max(przebiegi.time?.length ?? 0, przebiegi.watts?.length ?? 0, przebiegi.velocity_smooth?.length ?? 0, przebiegi.heartrate?.length ?? 0);
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const w = przebiegi.watts?.[i];
    const v = przebiegi.velocity_smooth?.[i];
    const maMoc = przebiegi.watts?.length ? (w ?? 0) > 0 : false;
    const maRuch = przebiegi.velocity_smooth?.length ? (v ?? 0) > 0.3 : false;
    const bezCzujnikow = !przebiegi.watts?.length && !przebiegi.velocity_smooth?.length;
    if (maMoc || maRuch || bezCzujnikow) idx.push(i);
  }
  return idx;
}

/**
 * Liczy realizację treningu i interwałów.
 * Dopasowanie: gdy liczba okrążeń w aktywności = liczba kroków planu, używa granic okrążeń;
 * w przeciwnym razie układa kroki planu po kolei na czasie ruchu.
 */
export function analizujTrening(
  kroki: KrokPlanu[],
  przebiegi: Record<string, number[]>,
  okrazenia: InterwalAktywnosci[]
): WynikAnalizy {
  const zCelem = kroki.filter((k) => k.cel);
  if (zCelem.length === 0) return { realizacja_pct: null, interwaly_pct: null, interwaly: [], dopasowanie: "brak" };

  const odcinki: { od: number; do: number }[] = [];
  let dopasowanie: WynikAnalizy["dopasowanie"] = "czas";
  const ok = okrazenia.filter((o) => o.start !== null && o.end !== null);
  if (ok.length === kroki.length && ok.length > 1) {
    dopasowanie = "okrążenia";
    for (const o of ok) odcinki.push({ od: o.start!, do: o.end! });
  } else {
    const ruch = probkiWRuchu(przebiegi);
    let pozycja = 0;
    for (const k of kroki) {
      const od = ruch[pozycja];
      const doIdx = ruch[Math.min(pozycja + k.sekundy, ruch.length) - 1];
      odcinki.push({ od: od ?? -1, do: doIdx ?? -1 });
      pozycja += k.sekundy;
    }
  }

  const interwaly: WynikInterwalu[] = [];
  let wszystkieSek = 0;
  let wszystkieWZakresie = 0;
  let robSek = 0;
  let robWZakresie = 0;

  kroki.forEach((k, i) => {
    const odc = odcinki[i];
    if (!k.cel || !odc || odc.od < 0 || odc.do < odc.od) {
      if (k.cel) interwaly.push({ n: k.n, opis: k.opis, sekundy: k.sekundy, cel: k.cel, srednia: null, w_zakresie_pct: null, roboczy: k.roboczy });
      return;
    }
    const seria = seriaDla(k.cel.rodzaj, przebiegi);
    if (!seria) {
      interwaly.push({ n: k.n, opis: k.opis, sekundy: k.sekundy, cel: k.cel, srednia: null, w_zakresie_pct: null, roboczy: k.roboczy });
      return;
    }
    const wycinek = seria.slice(odc.od, odc.do + 1).filter((v): v is number => v !== null && Number.isFinite(v));
    if (wycinek.length === 0) {
      interwaly.push({ n: k.n, opis: k.opis, sekundy: k.sekundy, cel: k.cel, srednia: null, w_zakresie_pct: null, roboczy: k.roboczy });
      return;
    }
    const wZakresie = wycinek.filter((v) => v >= k.cel!.od && v <= k.cel!.do).length;
    const pct = (wZakresie / wycinek.length) * 100;
    wszystkieSek += wycinek.length;
    wszystkieWZakresie += wZakresie;
    if (k.roboczy) {
      robSek += wycinek.length;
      robWZakresie += wZakresie;
    }
    interwaly.push({
      n: k.n,
      opis: k.opis,
      sekundy: k.sekundy,
      cel: k.cel,
      srednia: srednia(wycinek),
      w_zakresie_pct: Math.round(pct * 10) / 10,
      roboczy: k.roboczy,
    });
  });

  const zaokr = (x: number) => Math.round(x * 10) / 10;
  return {
    realizacja_pct: wszystkieSek ? zaokr((wszystkieWZakresie / wszystkieSek) * 100) : null,
    interwaly_pct: robSek ? zaokr((robWZakresie / robSek) * 100) : wszystkieSek ? zaokr((wszystkieWZakresie / wszystkieSek) * 100) : null,
    interwaly,
    dopasowanie,
  };
}

/** Próbkowanie przebiegów co `krok` sekund do wykresów. */
export function probkuj(przebiegi: Record<string, number[]>, krok = 5): Record<string, (number | null)[]> {
  const wynik: Record<string, (number | null)[]> = {};
  for (const [typ, dane] of Object.entries(przebiegi)) {
    if (!["time", "watts", "heartrate", "velocity_smooth", "cadence"].includes(typ)) continue;
    const out: (number | null)[] = [];
    for (let i = 0; i < dane.length; i += krok) {
      const okno = dane.slice(i, i + krok).filter((v) => v !== null && Number.isFinite(v));
      out.push(okno.length ? Math.round((okno.reduce((a, b) => a + b, 0) / okno.length) * 100) / 100 : null);
    }
    wynik[typ] = out;
  }
  return wynik;
}
