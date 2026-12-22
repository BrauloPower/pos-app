// Import szablonów treningów z plików: FIT (zaplanowany trening), ZWO, MRC, ERG.
// Działa w przeglądarce trenera; do bazy trafiają dopiero kroki w formacie aplikacji.

import type { Cel, Element, Krok } from "./kroki";

export type Prog = "ftp" | "lthr" | "hrmax" | "tempoBieg" | "tempoPlywanie";
/** Progi, dla których powstały pliki. Tempo w sekundach na km (bieg) i na 100 m (pływanie). */
export type Progi = Partial<Record<Prog, number | null>>;

type Jednostka = "%ftp" | "w" | "%lthr" | "bpm" | "%hrmax" | "%pace" | "mps";
interface SurowyCel {
  jedn: Jednostka;
  od: number;
  do: number;
}
type SurowyKrok = Omit<Krok, "cel"> & { cel?: SurowyCel | null };
type SurowyElement = SurowyKrok | { typ: "blok"; powtorzenia: number; kroki: SurowyKrok[] };

export interface Szablon {
  plik: string;
  nazwa: string;
  sport: string;
  opis: string;
  elementy: SurowyElement[];
  uwagi: string[];
}

export class BladPliku extends Error {}

const bezRozszerzenia = (n: string) => n.replace(/\.[^.]+$/, "").replace(/_+/g, " ").trim();

export function wczytajSzablon(plik: string, dane: ArrayBuffer): Szablon {
  const roz = plik.toLowerCase().split(".").pop();
  const s =
    roz === "fit"
      ? zFit(plik, dane)
      : roz === "zwo"
        ? zZwo(plik, new TextDecoder().decode(dane))
        : roz === "mrc" || roz === "erg"
          ? zMrc(plik, new TextDecoder().decode(dane))
          : null;
  if (!s) throw new BladPliku("Nieobsługiwany format. Wgraj FIT, ZWO, MRC albo ERG.");
  if (!s.elementy.length) throw new BladPliku("W pliku nie ma kroków treningu.");
  return { ...s, nazwa: s.nazwa.slice(0, 120) || "Trening", opis: s.opis.slice(0, 4000), uwagi: [...new Set(s.uwagi)] };
}

/* ------------------------------ Przeliczanie celów ------------------------------ */

const wszystkieKroki = (e: SurowyElement[]) => e.flatMap((x) => (x.typ === "blok" ? x.kroki : [x]));

function progCelu(c: SurowyCel, sport: string): Prog[] {
  if (c.jedn === "w") return ["ftp"];
  if (c.jedn === "bpm") return ["lthr"];
  if (c.jedn === "%hrmax") return ["lthr", "hrmax"];
  if (c.jedn === "mps") return [sport === "Swim" ? "tempoPlywanie" : "tempoBieg"];
  return [];
}

/** Progi potrzebne, żeby zamienić cele z pliku na % progu. */
export function potrzebneProgi(s: Szablon): Prog[] {
  return [...new Set(wszystkieKroki(s.elementy).flatMap((k) => (k.cel ? progCelu(k.cel, s.sport) : [])))];
}

/** Kroki w formacie aplikacji albo null, gdy brakuje progu. */
export function przelicz(s: Szablon, progi: Progi): Element[] | null {
  if (potrzebneProgi(s).some((p) => !progi[p])) return null;
  const cel = (c: SurowyCel): Cel => {
    const [rodzaj, f]: [Cel["rodzaj"], (x: number) => number] =
      c.jedn === "%ftp"
        ? ["power", (x) => x]
        : c.jedn === "w"
          ? ["power", (x) => (x / progi.ftp!) * 100]
          : c.jedn === "%lthr"
            ? ["hr", (x) => x]
            : c.jedn === "bpm"
              ? ["hr", (x) => (x / progi.lthr!) * 100]
              : c.jedn === "%hrmax"
                ? ["hr", (x) => (x * progi.hrmax!) / progi.lthr!]
                : c.jedn === "%pace"
                  ? ["pace", (x) => x]
                  : ["pace", (x) => (s.sport === "Swim" ? (x * progi.tempoPlywanie!) / 100 : (x * progi.tempoBieg!) / 1000) * 100];
    const z = (x: number) => Math.min(250, Math.max(1, Math.round(f(x))));
    return { rodzaj, od: z(c.od), do: z(c.do) };
  };
  const krok = (k: SurowyKrok): Krok => ({ ...k, cel: k.cel ? cel(k.cel) : null });
  return s.elementy.map((e) => (e.typ === "blok" ? { ...e, kroki: e.kroki.map(krok) } : krok(e)));
}

/* ------------------------------------- FIT ------------------------------------- */

type Pola = Map<number, number | string>;

/** Minimalny odczyt FIT: tylko wiadomości potrzebne do zaplanowanego treningu. */
function wiadomosciFit(dane: ArrayBuffer): { nr: number; pola: Pola }[] {
  const v = new DataView(dane);
  if (v.byteLength < 14 || v.getUint32(8, false) !== 0x2e464954) throw new BladPliku("To nie jest poprawny plik FIT.");
  let p = v.getUint8(0);
  const koniec = Math.min(v.byteLength, p + v.getUint32(4, true));
  type Def = { le: boolean; nr: number; pola: { nr: number; rozmiar: number; typ: number }[]; dev: number };
  const def = new Map<number, Def>();
  const wynik: { nr: number; pola: Pola }[] = [];
  while (p < koniec) {
    const h = v.getUint8(p++);
    const skompresowany = (h & 0x80) !== 0;
    const lokalny = skompresowany ? (h >> 5) & 0x3 : h & 0xf;
    if (!skompresowany && h & 0x40) {
      const le = v.getUint8(p + 1) === 0;
      const nr = v.getUint16(p + 2, le);
      const n = v.getUint8(p + 4);
      p += 5;
      const pola: Def["pola"] = [];
      for (let i = 0; i < n; i++, p += 3) pola.push({ nr: v.getUint8(p), rozmiar: v.getUint8(p + 1), typ: v.getUint8(p + 2) & 0x1f });
      let dev = 0;
      if (h & 0x20) {
        const nd = v.getUint8(p++);
        for (let i = 0; i < nd; i++, p += 3) dev += v.getUint8(p + 1);
      }
      def.set(lokalny, { le, nr, pola, dev });
      continue;
    }
    const d = def.get(lokalny);
    if (!d) throw new BladPliku("Plik FIT jest uszkodzony.");
    const pola: Pola = new Map();
    const potrzebna = d.nr === 0 || d.nr === 26 || d.nr === 27;
    for (const f of d.pola) {
      if (potrzebna) {
        if (f.typ === 7) {
          const b = new Uint8Array(dane, p, f.rozmiar);
          const zero = b.indexOf(0);
          const t = new TextDecoder().decode(zero >= 0 ? b.subarray(0, zero) : b).trim();
          if (t) pola.set(f.nr, t);
        } else if (f.rozmiar === 1) {
          const x = v.getUint8(p);
          if (x !== 0xff) pola.set(f.nr, x);
        } else if (f.rozmiar === 2) {
          const x = v.getUint16(p, d.le);
          if (x !== 0xffff) pola.set(f.nr, x);
        } else if (f.rozmiar === 4) {
          const x = v.getUint32(p, d.le);
          if (x !== 0xffffffff) pola.set(f.nr, x);
        }
      }
      p += f.rozmiar;
    }
    p += d.dev;
    if (potrzebna) wynik.push({ nr: d.nr, pola });
  }
  return wynik;
}

const SPORT_FIT: Record<number, string> = { 1: "Run", 2: "Ride", 5: "Swim", 11: "Hike", 12: "NordicSki", 17: "Hike" };
const STREFY_MOCY: [number, number][] = [[45, 55], [56, 75], [76, 90], [91, 105], [106, 120], [121, 150], [151, 200]];

function zFit(plik: string, dane: ArrayBuffer): Szablon {
  let w: ReturnType<typeof wiadomosciFit>;
  try {
    w = wiadomosciFit(dane);
  } catch (e) {
    if (e instanceof BladPliku) throw e;
    throw new BladPliku("Plik FIT jest uszkodzony albo niepełny.");
  }
  const typ = w.find((x) => x.nr === 0)?.pola.get(0);
  const kroki = w.filter((x) => x.nr === 27).map((x) => x.pola);
  if (typ === 4) throw new BladPliku("To zapis wykonanego treningu, a nie szablon. W TrainingPeaks wyeksportuj zaplanowany trening.");
  if (!kroki.length) throw new BladPliku("Ten plik FIT nie zawiera zaplanowanego treningu.");

  const trening = w.find((x) => x.nr === 26)?.pola;
  const sportNr = Number(trening?.get(4) ?? 2);
  const sport = sportNr === 10 && trening?.get(11) === 20 ? "WeightTraining" : (SPORT_FIT[sportNr] ?? "Other");
  const uwagi: string[] = [];
  const num = (p: Pola, nr: number) => (typeof p.get(nr) === "number" ? (p.get(nr) as number) : null);
  const txt = (p: Pola, nr: number) => (typeof p.get(nr) === "string" ? (p.get(nr) as string) : "");

  // Cel główny (pola 3–6) i dodatkowy (19–22): moc / tętno / tempo oraz kadencja
  const czytajCel = (typCelu: number | null, strefa: number | null, od: number | null, doo: number | null) => {
    const maZakres = !!od && !!doo;
    const [a, b] = maZakres ? [Math.min(od, doo), Math.max(od, doo)] : [0, 0];
    if (typCelu === 3) {
      if (maZakres) return { kadencja: { od: a, do: b } };
      return strefa ? { kadencja: { od: strefa, do: strefa } } : {};
    }
    if (typCelu === 4 || (typCelu !== null && typCelu >= 7 && typCelu <= 10)) {
      if (maZakres) {
        const waty = a >= 1000;
        return { cel: { jedn: waty ? ("w" as const) : ("%ftp" as const), od: waty ? a - 1000 : a, do: waty ? b - 1000 : b } };
      }
      const z = strefa ? STREFY_MOCY[strefa - 1] : undefined;
      if (z) {
        uwagi.push("Strefy mocy zamienione na % FTP (Coggan) – sprawdź zakresy.");
        return { cel: { jedn: "%ftp" as const, od: z[0], do: z[1] } };
      }
    }
    if (typCelu === 1 || typCelu === 13) {
      if (maZakres) {
        const bpm = a >= 100 && b > 100;
        return { cel: { jedn: bpm ? ("bpm" as const) : ("%hrmax" as const), od: bpm ? a - 100 : a, do: bpm ? b - 100 : b } };
      }
      if (strefa) uwagi.push("Cel w strefach tętna pominięty – ustaw go w edytorze.");
    }
    if (typCelu === 0 || typCelu === 12) {
      if (maZakres && (sport === "Run" || sport === "Swim")) return { cel: { jedn: "mps" as const, od: a / 1000, do: b / 1000 } };
      if (maZakres || strefa) uwagi.push("Cel prędkości pominięty – ustaw go w edytorze.");
    }
    return {};
  };

  type Poz = { start: number; el: SurowyElement };
  let lista: Poz[] = [];
  kroki.forEach((k, i) => {
    const idx = num(k, 254) ?? i;
    const trwanie = num(k, 1);
    const wartosc = num(k, 2);
    if (trwanie === 6 && wartosc !== null) {
      // powtórz od kroku `wartosc`, łącznie `target_value` razy; zagnieżdżone powtórzenia rozwijamy
      const w = lista.filter((x) => x.start >= wartosc);
      const plaskie = w.flatMap((x) => (x.el.typ === "blok" ? Array.from({ length: x.el.powtorzenia }, () => (x.el as { kroki: SurowyKrok[] }).kroki).flat() : [x.el]));
      if (plaskie.length) {
        lista = lista.filter((x) => x.start < wartosc);
        lista.push({ start: wartosc, el: { typ: "blok", powtorzenia: Math.min(50, Math.max(1, num(k, 4) ?? 1)), kroki: plaskie } });
      }
      return;
    }
    const glowny = czytajCel(num(k, 3), num(k, 4), num(k, 5), num(k, 6));
    const dodatkowy = czytajCel(num(k, 19), num(k, 20), num(k, 21), num(k, 22));
    const intensywnosc = num(k, 7);
    let opis = txt(k, 0) || (intensywnosc === 2 ? "Rozgrzewka" : intensywnosc === 3 ? "Schłodzenie" : "");
    const krok: SurowyKrok = {
      typ: "krok",
      cel: glowny.cel ?? dodatkowy.cel ?? null,
      kadencja: glowny.kadencja ?? dodatkowy.kadencja ?? null,
    };
    if ((trwanie === 0 || trwanie === 28) && wartosc) krok.czas = Math.max(1, Math.round(wartosc / 1000));
    else if (trwanie === 1 && wartosc) krok.dystans = Math.max(1, Math.round(wartosc / 100));
    else {
      krok.czas = 300;
      opis = [opis, "do przycisku LAP"].filter(Boolean).join(" ");
      uwagi.push("Krok bez czasu i dystansu dostał 5 min – popraw w edytorze.");
    }
    lista.push({ start: idx, el: { ...krok, opis: opis.slice(0, 80) } });
  });
  return { plik, nazwa: (trening && txt(trening, 8)) || bezRozszerzenia(plik), sport, opis: "", elementy: lista.map((x) => x.el), uwagi };
}

/* ------------------------------------- ZWO ------------------------------------- */

const encje = (t: string) =>
  t
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();

function zZwo(plik: string, xml: string): Szablon {
  const pole = (n: string) => encje(xml.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`, "i"))?.[1] ?? "");
  const tresc = xml.match(/<workout(?:\s[^>]*)?>([\s\S]*?)<\/workout>/i)?.[1];
  if (tresc === undefined) throw new BladPliku("To nie jest poprawny plik ZWO.");
  const bieg = pole("sportType").toLowerCase() === "run";
  const naDystans = pole("durationType").toLowerCase() === "distance";
  const jedn: Jednostka = bieg ? "%pace" : "%ftp";
  const uwagi: string[] = [];
  const elementy: SurowyElement[] = [];

  for (const m of tresc.matchAll(/<([A-Za-z]+)((?:\s+[\w:]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*\/?>/g)) {
    const a: Record<string, number> = {};
    for (const x of m[2].matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[x[1].toLowerCase()] = Number(x[2] ?? x[3]);
    const l = (n: string) => (Number.isFinite(a[n]) && a[n] > 0 ? a[n] : null);
    const kad = (k: string, od = "", doo = ""): Krok["kadencja"] => {
      const [x, y] = [l(od), l(doo)];
      if (x && y) return { od: Math.round(Math.min(x, y)), do: Math.round(Math.max(x, y)) };
      const c = l(k);
      return c ? { od: Math.round(c), do: Math.round(c) } : null;
    };
    const ile = (n: string) => {
      const x = Math.round(l(n) ?? 0);
      return naDystans ? { dystans: x || null } : { czas: x || null };
    };
    const cel = (od: number | null, doo: number | null): SurowyCel | null => {
      const x = od ?? doo;
      const y = doo ?? od;
      return x && y ? { jedn, od: x * 100, do: y * 100 } : null;
    };
    const typ = m[1].toLowerCase();
    if (typ === "warmup" || typ === "cooldown" || typ === "ramp") {
      let [x, y] = [l("powerlow") ?? l("power"), l("powerhigh") ?? l("power")];
      // programy różnie zapisują schłodzenie – zawsze w dół, rozgrzewka zawsze w górę
      if (x && y && ((typ === "warmup" && x > y) || (typ === "cooldown" && x < y))) [x, y] = [y, x];
      elementy.push({
        typ: "krok",
        ...ile("duration"),
        cel: cel(x, y),
        rampa: !!x && !!y && x !== y,
        kadencja: kad("cadence", "cadencelow", "cadencehigh"),
        opis: typ === "warmup" ? "Rozgrzewka" : typ === "cooldown" ? "Schłodzenie" : "",
      });
    } else if (typ === "steadystate") {
      const p = l("power");
      elementy.push({ typ: "krok", ...ile("duration"), cel: cel(p ?? l("powerlow"), p ?? l("powerhigh")), kadencja: kad("cadence", "cadencelow", "cadencehigh"), opis: "" });
    } else if (typ === "intervalst") {
      const on = l("onpower");
      const off = l("offpower");
      elementy.push({
        typ: "blok",
        powtorzenia: Math.min(50, Math.max(1, Math.round(l("repeat") ?? 1))),
        kroki: [
          { typ: "krok", ...ile("onduration"), cel: cel(on ?? l("poweronlow"), on ?? l("poweronhigh")), kadencja: kad("cadence", "cadencelow", "cadencehigh"), opis: "" },
          { typ: "krok", ...ile("offduration"), cel: cel(off ?? l("powerofflow"), off ?? l("poweroffhigh")), kadencja: kad("cadenceresting"), opis: "" },
        ],
      });
    } else if (typ === "freeride" || typ === "maxeffort") {
      elementy.push({ typ: "krok", ...ile("duration"), cel: null, kadencja: kad("cadence"), opis: typ === "maxeffort" ? "Maksymalnie" : "Jazda swobodna" });
      if (typ === "maxeffort") uwagi.push("Odcinek „maksymalnie” nie ma celu mocy – ustaw go w edytorze.");
    }
  }
  return { plik, nazwa: pole("name") || bezRozszerzenia(plik), sport: bieg ? "Run" : "Ride", opis: pole("description"), elementy, uwagi };
}

/* ----------------------------------- MRC / ERG ----------------------------------- */

function zMrc(plik: string, tekst: string): Szablon {
  const naglowek = tekst.match(/\[COURSE HEADER\]([\s\S]*?)\[END COURSE HEADER\]/i)?.[1];
  const dane = tekst.match(/\[COURSE DATA\]([\s\S]*?)\[END COURSE DATA\]/i)?.[1];
  if (naglowek === undefined || dane === undefined) throw new BladPliku("To nie jest poprawny plik MRC / ERG.");
  const pole = (n: string) => naglowek.match(new RegExp(`^\\s*${n}\\s*=\\s*(.*)$`, "im"))?.[1].trim() ?? "";
  const jedn: Jednostka = /MINUTES\s+WATTS/i.test(naglowek) || (!/MINUTES\s+PERCENT/i.test(naglowek) && /\.erg$/i.test(plik)) ? "w" : "%ftp";
  const punkty = dane
    .split(/\r?\n/)
    .map((x) => x.trim().split(/[\s,;]+/).map(Number))
    .filter((x) => x.length >= 2 && Number.isFinite(x[0]) && Number.isFinite(x[1]));
  const elementy: SurowyElement[] = [];
  for (let i = 1; i < punkty.length; i++) {
    const czas = Math.round((punkty[i][0] - punkty[i - 1][0]) * 60);
    if (czas <= 0) continue;
    const [a, b] = [punkty[i - 1][1], punkty[i][1]];
    const cel = a > 0 && b > 0 ? { jedn, od: a, do: b } : null;
    elementy.push({ typ: "krok", czas, cel, rampa: !!cel && a !== b, opis: "" });
  }
  // Zwykły odcinek zapisany kilkoma punktami łączymy w jeden krok
  const polaczone: SurowyElement[] = [];
  for (const e of elementy as SurowyKrok[]) {
    const p = polaczone.at(-1) as SurowyKrok | undefined;
    if (p && !p.rampa && !e.rampa && p.cel?.od === e.cel?.od && p.cel?.do === e.cel?.do) p.czas = (p.czas ?? 0) + (e.czas ?? 0);
    else polaczone.push({ ...e });
  }
  const plikNazwa = pole("FILE NAME");
  return { plik, nazwa: bezRozszerzenia(plik) || bezRozszerzenia(plikNazwa), sport: "Ride", opis: pole("DESCRIPTION"), elementy: polaczone, uwagi: [] };
}
