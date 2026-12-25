// Import cyklu z Excela trenera motorycznego: arkusze „Trening” (bloki „Trening A”, „Trening B”…) i „Rozgrzewka”.
// Zasada: czego nie da się odczytać jednoznacznie, tego nie zgadujemy – oryginalny wpis trafia do uwagi i na listę do sprawdzenia.
import { BladPliku, type Arkusz } from "@/lib/plan/xlsx";
import { linkFilmu, pelnaNazwa, uprosc, type Cwiczenie } from "./cwiczenia";
import {
  czytajPrzerwe, MAKS_SESJI, MAKS_TYGODNI, nowaPozycja, nowaSesja, normalizujGrupy, pustyCel, tekstZakresu,
  type CelForm, type Jednostka, type PozycjaForm, type ProgramForm, type Rozgrzewka, type SesjaForm,
} from "./programy";

type ZBiblioteki = Pick<Cwiczenie, "id" | "name" | "name_pl" | "video_url" | "archived_at">;

export interface CwiczenieZPliku {
  /** w formularzu programu stoi zamiast identyfikatora ćwiczenia */
  klucz: string;
  /** nazwa tak, jak w pliku */
  nazwa: string;
  film: string | null;
  /** identyfikator z biblioteki */
  id: string | null;
  jak: "nazwa" | "film" | null;
}
export interface PozycjaRozgrzewkiZPliku {
  klucz: string;
  quantity: string;
  tempo: string;
  note: string;
}
export interface DoSprawdzenia {
  /** klucz wiersza programu */
  wiersz: string | null;
  tekst: string;
}
export interface CyklZPliku {
  osoba: string;
  form: ProgramForm;
  cwiczenia: CwiczenieZPliku[];
  rozgrzewka: PozycjaRozgrzewkiZPliku[];
  sprawdz: DoSprawdzenia[];
}

/* ------------------------------ Pojedyncze wpisy ------------------------------ */

const niepuste = (t: (string | null | undefined | false)[]) => t.filter((x): x is string => !!x && !!x.trim()).map((x) => x.trim());
/** Łączy dopiski w jeden tekst: kropka między nimi, bez powtórzeń. */
const zdania = (...t: (string | null | undefined | false)[]) => {
  const l = [...new Set(niepuste(t))];
  return l.map((x, i) => (i < l.length - 1 ? zKropka(x) : x)).join(" ");
};
const zKropka = (t: string) => (/[.!?…]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);

/** „1a. Front Squat” → numer 1, litera a, nazwa */
export function czytajNumer(t: string): { nr: number | null; litera: string | null; nazwa: string } {
  const m = /^(\d{1,2})\s?([a-z])?\s*[.)]\s*(?=\S)/i.exec(t) ?? /^(\d{1,2})([a-z])\s+(?=\S)/i.exec(t);
  const nazwa = (m ? t.slice(m[0].length) : t).replace(/\s+/g, " ").trim();
  return { nr: m ? Number(m[1]) : null, litera: m?.[2]?.toLowerCase() ?? null, nazwa };
}

const JEDNOSTKA: [RegExp, Jednostka, number][] = [
  [/^(min|minut[ay]?)$/, "seconds", 60],
  [/^(s|sek|sekund[ay]?)$/, "seconds", 1],
  [/^(m|metr|metry|metrow)$/, "meters", 1],
  [/^(powt|powtorzen|powtorzenia|ruch|ruchow|ruchy|rep|reps|x)$/, "reps", 1],
];

export interface Ilosc {
  serie: number;
  min: number;
  maks: number;
  unit: Jednostka;
  per_side: boolean;
  /** tekst, którego nie rozumiemy – do uwagi */
  reszta: string;
}
/** „3x10-12 na stronę”, „3x30s”, „3x10na nogę”, „15 na stronę” (jedna seria). Niejasne → null. */
export function czytajIlosc(t: string): Ilosc | null {
  const m = /^\s*(?:(\d{1,2})\s*(?:x|×|\*|serie?\s+po|serii\s+po)\s*)?(\d{1,4})(?:\s*([-–—/])\s*(\d{1,4}))?(?![\d,.]*\d)/iu.exec(t);
  if (!m) return null;
  const serie = m[1] ? Number(m[1]) : 1;
  const a = Number(m[2]);
  const b = m[4] ? Number(m[4]) : a;
  // „5/5” to raczej strony niż zakres, a „12-10” to zapis malejący
  if (serie < 1 || serie > 30 || a < 1 || b < a || (m[3] === "/" && b === a)) return null;
  let reszta = t.slice(m[0].length).trim();
  let unit: Jednostka = "reps";
  let razy = 1;
  const slowo = /^\p{L}+/u.exec(reszta)?.[0];
  const j = slowo && JEDNOSTKA.find(([w]) => w.test(uprosc(slowo)));
  if (j) {
    [, unit, razy] = j;
    reszta = reszta.slice(slowo.length).replace(/^\./, "").trim();
  }
  const strona = /^(na|\/|per)\s*(kazd\p{L}+\s+)?(stron\p{L}*|nog\p{L}*|rek\p{L}*|reke|str|side|leg|arm)\b\.?/u.exec(uprosc(reszta));
  if (strona) reszta = reszta.slice(strona[0].length).trim();
  reszta = reszta.replace(/^[,;.\s-]+/, "");
  // kolejne liczby („3x5, 2x3”, „3x5+5”) zmieniają sens zapisu
  if (/^[+x×*/]|\d/.test(reszta)) return null;
  return { serie, min: a * razy, maks: b * razy, unit, per_side: !!strona, reszta };
}

/** 2110 → kod tempa; „X”, „wolno” → do uwagi; „-” → nic */
export function czytajTempo(t: string): { tempo: string; uwaga: string; zero?: boolean } {
  const s = t.trim();
  if (!s || /^[-–—]+$/.test(s)) return { tempo: "", uwaga: "" };
  const kod = s.toUpperCase().replace(/[\s\-–—./:]/g, "");
  if (/^[0-9X]{4}$/.test(kod)) return { tempo: kod, uwaga: "" };
  // Excel gubi zero na początku liczby: 0110 → 110
  if (/^\d{3}$/.test(s)) return { tempo: `0${s}`, uwaga: "", zero: true };
  return { tempo: "", uwaga: `Tempo: ${s}` };
}

/** „180s do skoków” → 180 i dopisek; „2-3 min” → 120-180 */
export function czytajPrzerweZPliku(t: string): { przerwa: string; uwaga: string } | null {
  const s = t.trim();
  if (!s || /^[-–—]+$/.test(s)) return { przerwa: "", uwaga: "" };
  const m = /^(\d[\d:,.]*(?:\s*[-–—]\s*\d[\d:,.]*)?\s*(?:min(?:ut[ay]?)?\.?|s(?:ek(?:und[ay]?)?)?\.?|['"′″])?)(?!\p{L})\s*([\s\S]*)$/iu.exec(s);
  if (!m) return null;
  const w = czytajPrzerwe(m[1].replace(/['′]$/, " min").replace(/["″]$/, " s").replace(/minut[ay]?$/i, "min").replace(/sekund[ay]?$/i, "s").trim());
  // liczba bez jednostki poniżej 10 to najpewniej minuty – nie zgadujemy
  if (!w || w[0] === null || w[0] < 10) return null;
  return { przerwa: `${w[0]}${w[1] ? `-${w[1]}` : ""}`, uwaga: m[2] ? `Przerwa: ${s}` : "" };
}

/** Wpis w kolumnie tygodnia: ciężar („60”, „60 kg”, „80%”), serie („4x3”), RPE albo ich połączenie. Niejasne → null. */
export function czytajTydzien(t: string, baza: Ilosc | null): { cel: CelForm; procent: boolean } | null {
  let s = t.trim().replace(/,(?=\d)/g, ".");
  const cel = pustyCel();
  if (!s || /^[-–—]+$/.test(s)) return { cel, procent: false };
  const wytnij = (w: RegExp) => {
    const m = w.exec(s);
    if (m) s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.trim();
    return m;
  };
  const liczba = (x: string) => String(Number(x)).replace(".", ",");
  const rpe = wytnij(/\brpe\s*:?\s*(\d{1,2}(?:\.5)?)(?![\d/.-])/i);
  if (rpe) cel.rpe = liczba(rpe[1]);
  const pct = wytnij(/(?:@\s*)?(\d{1,3}(?:\.\d)?)\s*%/);
  const kg = wytnij(/(?:[@x×*]\s*)?(\d{1,3}(?:\.\d{1,2})?)\s*kg\b/i);
  if (pct && kg) return null;
  if (pct) cel.ciezar = liczba(pct[1]);
  if (kg) cel.ciezar = liczba(kg[1]);
  s = s.replace(/^[,;@\s]+|[,;@\s]+$/g, "");
  if (/^\d{1,3}(\.\d{1,2})?$/.test(s) && !cel.ciezar) {
    cel.ciezar = liczba(s);
    s = "";
  }
  if (s) {
    const i = czytajIlosc(s);
    // „3x80” to raczej 3 powtórzenia po 80 kg niż 80 powtórzeń; „8x60, 8x70” to zapis kolejnych serii
    if (!i || !/[x×*]/i.test(s) || i.reszta || (i.unit === "reps" && (baza?.unit ?? "reps") === "reps" && i.maks > 30)) return null;
    const powt = tekstZakresu(i.min, i.maks);
    if (!baza || i.serie !== baza.serie || i.min !== baza.min || i.maks !== baza.maks) cel.serie = `${i.serie}x${powt}`;
  }
  return { cel, procent: !!pct };
}

/* ------------------------------ Cały plik ------------------------------ */

const BLOK = /^trening\s+([a-z]|\d{1,2})(?![\p{L}\d])\s*[-–—:.]?\s*([\s\S]*)$/iu;
const adres = (t: string) => /^(https?:\/\/|www\.|youtu)/i.test(t.trim());

interface Kolumny {
  ilosc: number;
  tempo: number;
  przerwa: number;
  tygodnie: Map<number, number>;
}
function kolumny(naglowek: string[]): Kolumny {
  const n = naglowek.map(uprosc);
  const znajdz = (w: RegExp) => n.findIndex((x, i) => i > 0 && w.test(x));
  const tygodnie = new Map<number, number>();
  n.forEach((x, i) => {
    const m = /^(?:tydzien|tydz|tyg|week)\.?\s*(\d{1,2})$/.exec(x);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= MAKS_TYGODNI) tygodnie.set(i, Number(m[1]));
  });
  return { ilosc: znajdz(/^(ilosc|serie|objetosc)/), tempo: znajdz(/^tempo/), przerwa: znajdz(/^przerw/), tygodnie };
}

/** Reszta wiersza poza znanymi kolumnami: link do filmu i uwaga trenera. */
function dodatki(w: string[], linki: string[], pomin: Set<number>): { film: string | null; uwaga: string; linkiUwag: string[] } {
  let film = linki[0] || null;
  const uwagi: string[] = [];
  const linkiUwag: string[] = [];
  w.forEach((t, i) => {
    if (i === 0 || pomin.has(i) || !t) return;
    if (adres(t)) film ??= linki[i] || t;
    else {
      uwagi.push(t.replace(/\s+/g, " "));
      if (linki[i]) linkiUwag.push(linki[i]);
    }
  });
  return { film: film ? linkFilmu(film).url : null, uwaga: uwagi.join(" "), linkiUwag };
}

const idFilmu = (url: string | null) => /[?&]v=([\w-]{11})/.exec(url ?? "")?.[1] ?? null;
/** Do porównania nazw: bez znaków przestankowych, żeby „World's” i „Worlds” znaczyły to samo. */
const klucz = (t: string) => uprosc(t).replace(/['’`.]/g, "").replace(/[-–—_/]+/g, " ").replace(/\s+/g, " ").trim();

export function dopasuj(nazwa: string, film: string | null, biblioteka: ZBiblioteki[]): Pick<CwiczenieZPliku, "id" | "jak"> {
  const k = klucz(nazwa);
  const poNazwie = biblioteka.find((c) => klucz(c.name) === k) ?? biblioteka.find((c) => klucz(pelnaNazwa(c)) === k || (c.name_pl && klucz(c.name_pl) === k));
  if (poNazwie) return { id: poNazwie.id, jak: "nazwa" };
  const f = idFilmu(film);
  const poFilmie = f ? biblioteka.filter((c) => idFilmu(c.video_url) === f) : [];
  return poFilmie.length === 1 ? { id: poFilmie[0].id, jak: "film" } : { id: null, jak: null };
}

export function czytajCykl(arkusze: Arkusz[], biblioteka: ZBiblioteki[]): CyklZPliku {
  const zBlokiem = (a: Arkusz) => a.wiersze.some((w) => BLOK.test(w[0] ?? "") && kolumny(w).ilosc > 0);
  const trening = arkusze.find((a) => /trening/i.test(a.nazwa) && zBlokiem(a)) ?? arkusze.find(zBlokiem);
  if (!trening) throw new BladPliku("Nie znaleziono w pliku bloków „Trening A”, „Trening B”… z kolumną „Ilość”. Wgraj plik zbudowany jak plan trenera motorycznego.");

  const cwiczenia: CwiczenieZPliku[] = [];
  const sprawdz: DoSprawdzenia[] = [];
  const cwiczenie = (nazwa: string, film: string | null): string => {
    const k = klucz(nazwa);
    let c = cwiczenia.find((x) => klucz(x.nazwa) === k);
    if (!c) {
      const czysta = nazwa.slice(0, 120);
      c = { klucz: `plik:${cwiczenia.length}`, nazwa: czysta.charAt(0).toUpperCase() + czysta.slice(1), film, ...dopasuj(nazwa, film, biblioteka) };
      cwiczenia.push(c);
    } else if (!c.film && film) Object.assign(c, { film }, c.id ? {} : dopasuj(nazwa, film, biblioteka));
    return c.klucz;
  };

  const dane = new Map<string, string>();
  const sesje: SesjaForm[] = [];
  const uwagiProgramu: string[] = [];
  let sesja: SesjaForm | null = null;
  let kol: Kolumny | null = null;
  let pomin = new Set<number>();
  let najdalszy = 0;

  trening.wiersze.forEach((w, i) => {
    const a = (w[0] ?? "").trim();
    const blok = BLOK.exec(a);
    if (blok && kolumny(w).ilosc > 0) {
      kol = kolumny(w);
      pomin = new Set([kol.ilosc, kol.tempo, kol.przerwa, ...kol.tygodnie.keys()]);
      const opis = blok[2].replace(/\s+/g, " ").trim();
      const krotki = opis.replace(/\s*\([\s\S]*$/, "").trim();
      const label = `${blok[1].toUpperCase()}${krotki ? ` – ${krotki}` : ""}`;
      sesja = nowaSesja(label.slice(0, 40).trim());
      // dopisek w nawiasie nie mieści się w nazwie sesji, więc zostaje w uwagach
      if (opis !== krotki || label.length > 40) uwagiProgramu.push(`Trening ${blok[1].toUpperCase()}: ${opis}`);
      sesje.push(sesja);
      return;
    }
    if (/^uwagi\b/i.test(a)) {
      kol = null;
      const t = [a.replace(/^uwagi\s*:?\s*/i, ""), ...w.slice(1)].filter(Boolean).join("\n").trim();
      if (t) uwagiProgramu.push(t);
      return;
    }
    if (!kol || !sesja) {
      if (!sesje.length && a && w[1]) dane.set(uprosc(a).replace(/:$/, ""), w[1].replace(/\s+/g, " ").trim());
      else if (sesje.length && a) uwagiProgramu.push(w.filter((t) => t && !adres(t)).join(" "));
      return;
    }
    const k = kol as Kolumny;
    const s = sesja as SesjaForm;
    const pole = (nr: number) => (nr > 0 ? (w[nr] ?? "").replace(/\s+/g, " ").trim() : "");
    if (!a) {
      const t = w.filter((x) => x && !adres(x)).join(" ");
      if (t) uwagiProgramu.push(`Trening ${s.label}: ${t}`);
      return;
    }
    const { nr, litera, nazwa } = czytajNumer(a);
    // wiersz bez numeru i bez ilości to dopisek, a nie ćwiczenie
    if (nr === null && !pole(k.ilosc)) {
      uwagiProgramu.push(`Trening ${s.label}: ${w.filter((x) => x && !adres(x)).join(" ")}`);
      return;
    }
    const { film, uwaga, linkiUwag } = dodatki(w, trening.linki[i] ?? [], pomin);
    const poz: PozycjaForm = { ...nowaPozycja(cwiczenie(nazwa, film)), grupa: litera ? nr : null, serie: "", powt: "", przerwa: "" };
    const problem = (tekst: string) => sprawdz.push({ wiersz: poz.klucz, tekst: `${s.label} · ${nazwa}: ${tekst}` });
    const uwagi: string[] = [uwaga];

    const ilosc = czytajIlosc(pole(k.ilosc));
    if (ilosc) {
      Object.assign(poz, { serie: String(ilosc.serie), powt: tekstZakresu(ilosc.min, ilosc.maks), unit: ilosc.unit, per_side: ilosc.per_side });
      if (ilosc.reszta) uwagi.push(zKropka(ilosc.reszta));
    } else {
      problem(pole(k.ilosc) ? `nie rozumiem ilości „${pole(k.ilosc)}”. Wpisz serie i powtórzenia.` : "w pliku nie ma ilości. Wpisz serie i powtórzenia.");
      if (pole(k.ilosc)) uwagi.push(zKropka(`Ilość: ${pole(k.ilosc)}`));
    }
    const tempo = czytajTempo(pole(k.tempo));
    poz.tempo = tempo.tempo;
    if (tempo.uwaga) uwagi.push(zKropka(tempo.uwaga));
    if (tempo.zero) problem(`tempo „${pole(k.tempo)}” ma trzy cyfry. Przyjąłem ${tempo.tempo}.`);
    const przerwa = czytajPrzerweZPliku(pole(k.przerwa));
    if (przerwa) {
      poz.przerwa = przerwa.przerwa;
      if (przerwa.uwaga) uwagi.push(zKropka(przerwa.uwaga));
    } else {
      problem(`nie rozumiem przerwy „${pole(k.przerwa)}”. Wpis jest w uwadze.`);
      uwagi.push(zKropka(`Przerwa: ${pole(k.przerwa)}`));
    }

    const tygodnie = [...k.tygodnie].map(([kolumna, t]) => ({ t, wpis: pole(kolumna), w: czytajTydzien(pole(kolumna), ilosc) }));
    if (tygodnie.some((x) => x.w?.procent)) poz.load_unit = "procent";
    for (const x of tygodnie) {
      if (!x.wpis) continue;
      najdalszy = Math.max(najdalszy, x.t);
      if (x.w && (!x.w.cel.ciezar || x.w.procent === (poz.load_unit === "procent"))) poz.cele[x.t] = x.w.cel;
      else {
        problem(`tydzień ${x.t}: nie wiem, jak odczytać „${x.wpis}”. Wpis jest w uwadze.`);
        uwagi.push(zKropka(`Tydzień ${x.t}: ${x.wpis}`));
      }
    }
    for (const l of linkiUwag) {
      problem("w uwadze był link do filmu. Dodaj go w bibliotece, np. jako łatwiejszy wariant.");
      uwagi.push(l);
    }
    const calaUwaga = zdania(...uwagi);
    if (calaUwaga.length > 500) problem("uwaga jest dłuższa niż 500 znaków, więc została skrócona.");
    poz.uwaga = calaUwaga.slice(0, 500);
    s.pozycje.push(poz);
  });

  const pelne = sesje.filter((s) => s.pozycje.length).map((s) => ({ ...s, pozycje: normalizujGrupy(s.pozycje) }));
  if (!pelne.length) throw new BladPliku("W pliku nie ma żadnych ćwiczeń pod nagłówkami „Trening A”, „Trening B”…");
  if (pelne.length > MAKS_SESJI) throw new BladPliku(`W pliku jest ${pelne.length} sesji, a program może mieć najwyżej ${MAKS_SESJI}.`);

  const dlugosc = Number(/\d{1,2}/.exec(dane.get("dlugosc cyklu") ?? "")?.[0] ?? 0);
  const kolumnyTygodni = Math.max(0, ...trening.wiersze.filter((w) => BLOK.test(w[0] ?? "")).flatMap((w) => [...kolumny(w).tygodnie.values()]));
  const cel = dane.get("cel") ?? "";
  const notes = uwagiProgramu.join("\n\n").trim();
  if (notes.length > 4000) sprawdz.push({ wiersz: null, tekst: "Uwagi do programu są dłuższe niż 4000 znaków, więc zostały skrócone." });
  return {
    osoba: niepuste([dane.get("imie"), dane.get("nazwisko")]).join(" "),
    form: {
      id: null, athlete_id: null, name: (cel || "Program siłowy").slice(0, 120), goal: cel.slice(0, 500), notes: notes.slice(0, 4000),
      tygodni: Math.min(MAKS_TYGODNI, Math.max(1, dlugosc || kolumnyTygodni || 4, najdalszy)), updated_at: null, sesje: pelne,
    },
    rozgrzewka: czytajRozgrzewke(arkusze.find((a) => a !== trening && /rozgrzewk/i.test(a.nazwa)), cwiczenie),
    cwiczenia,
    sprawdz,
  };
}

/** Wpisy w stylu „to samo, ale jednonóż” albo „powtórz 6,7 bokiem” odnoszą się do poprzednich ćwiczeń. */
const ODWOLANIE = /^(to samo|powtorz|jak wyzej|j\.? ?w\.?($|\s))/;

function czytajRozgrzewke(a: Arkusz | undefined, cwiczenie: (nazwa: string, film: string | null) => string): PozycjaRozgrzewkiZPliku[] {
  const wynik: PozycjaRozgrzewkiZPliku[] = [];
  if (!a) return wynik;
  const nr = a.wiersze.findIndex((w) => kolumny(w).ilosc > 0);
  const k = nr >= 0 ? kolumny(a.wiersze[nr]) : { ilosc: 1, tempo: 2, przerwa: -1, tygodnie: new Map<number, number>() };
  const pomin = new Set([k.ilosc, k.tempo]);
  a.wiersze.forEach((w, i) => {
    const t = (w[0] ?? "").replace(/\s+/g, " ").trim();
    if (i <= nr || !t) return;
    const { nr: numer, nazwa } = czytajNumer(t);
    const ilosc = (w[k.ilosc] ?? "").replace(/\s+/g, " ").trim();
    const tempo = czytajTempo(k.tempo > 0 ? (w[k.tempo] ?? "") : "");
    const { film, uwaga } = dodatki(w, a.linki[i] ?? [], pomin);
    if (ODWOLANIE.test(uprosc(nazwa)) || (numer === null && !ilosc)) {
      const ost = wynik.at(-1);
      const dopisek = zKropka(`${nazwa.replace(/^\*\s*/, "")}${ilosc && !ODWOLANIE.test(uprosc(ilosc)) ? ` (${ilosc})` : ""}`);
      if (ost && !ost.note.includes(dopisek)) ost.note = zdania(ost.note, dopisek, uwaga).slice(0, 500);
      return;
    }
    wynik.push({ klucz: cwiczenie(nazwa, film), quantity: ilosc.slice(0, 30), tempo: tempo.tempo, note: zdania(tempo.uwaga && zKropka(tempo.uwaga.replace(/^Tempo: /, "").replace(/^./, (z) => z.toUpperCase())), uwaga, ilosc.length > 30 && zKropka(`Ilość: ${ilosc}`)).slice(0, 500) });
  });
  return wynik.slice(0, 30);
}

/* ------------------------------ Podpowiedzi w podglądzie ------------------------------ */

/** Zawodnik o imieniu i nazwisku z pliku, w dowolnej kolejności. */
export function znajdzOsobe<T extends { nazwa: string }>(osoba: string, lista: T[]): T | null {
  const slowa = uprosc(osoba).split(" ").filter(Boolean);
  if (slowa.length < 2) return null;
  const pasuje = lista.filter((z) => {
    const n = uprosc(z.nazwa).split(" ");
    return slowa.every((s) => n.includes(s));
  });
  return pasuje.length === 1 ? pasuje[0] : null;
}

/** Istniejący zestaw, w którym są już wszystkie ćwiczenia z pliku w tych samych ilościach. */
export function takaSamaRozgrzewka(poz: PozycjaRozgrzewkiZPliku[], cwiczenia: CwiczenieZPliku[], zestawy: Rozgrzewka[]): Rozgrzewka | null {
  const bezSpacji = (t: string | null) => uprosc(t ?? "").replace(/[\s.]/g, "");
  const id = new Map(cwiczenia.map((c) => [c.klucz, c.id]));
  if (!poz.length) return null;
  return zestawy.find((z) => poz.every((p) => z.pozycje.some((x) => x.exercise_id === id.get(p.klucz) && bezSpacji(x.quantity) === bezSpacji(p.quantity)))) ?? null;
}

/** Do zapisu: ćwiczenia z pliku zamienione na identyfikatory z biblioteki. */
export const zIdentyfikatorami = (f: ProgramForm, id: (klucz: string) => string): ProgramForm => ({
  ...f,
  sesje: f.sesje.map((s) => ({ ...s, pozycje: s.pozycje.map((w) => ({ ...w, exercise_id: id(w.exercise_id) })) })),
});
