// Odczyt pliku .xlsx w przeglądarce (bez wysyłania go na serwer). Plik to archiwum ZIP z arkuszami w XML.

export interface Arkusz {
  nazwa: string;
  wiersze: string[][];
  /** adresy z komórek: hiperłącza i formuły HIPERŁĄCZE, w tym samym układzie co `wiersze` */
  linki: string[][];
}

const MAKS_PLIK = 5 * 1024 * 1024;
const MAKS_CZESC = 20 * 1024 * 1024;
const MAKS_WIERSZY = 400;
const MAKS_KOLUMN = 30;

export class BladPliku extends Error {}

async function rozpakuj(dane: Uint8Array): Promise<Uint8Array> {
  const czytnik = new Blob([dane as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const kawalki: Uint8Array[] = [];
  let ile = 0;
  for (;;) {
    const { done, value } = await czytnik.read();
    if (done) break;
    ile += value.length;
    if (ile > MAKS_CZESC) throw new BladPliku("Plik jest za duży po rozpakowaniu.");
    kawalki.push(value);
  }
  const wynik = new Uint8Array(ile);
  let p = 0;
  for (const k of kawalki) {
    wynik.set(k, p);
    p += k.length;
  }
  return wynik;
}

/** Spis plików z archiwum; treść rozpakowujemy dopiero przy odczycie. */
function archiwum(buf: ArrayBuffer): Map<string, () => Promise<string>> {
  const v = new DataView(buf);
  let koniec = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      koniec = i;
      break;
    }
  }
  if (koniec < 0) throw new BladPliku("To nie jest plik .xlsx. Zapisz go w Excelu jako „Skoroszyt programu Excel (.xlsx)”.");
  const n = v.getUint16(koniec + 10, true);
  let p = v.getUint32(koniec + 16, true);
  const pliki = new Map<string, () => Promise<string>>();
  for (let i = 0; i < n && v.getUint32(p, true) === 0x02014b50; i++) {
    const metoda = v.getUint16(p + 10, true);
    const rozmiar = v.getUint32(p + 20, true);
    const dlNazwy = v.getUint16(p + 28, true);
    const lokalny = v.getUint32(p + 42, true);
    const nazwa = new TextDecoder().decode(new Uint8Array(buf, p + 46, dlNazwy));
    pliki.set(nazwa, async () => {
      const od = lokalny + 30 + v.getUint16(lokalny + 26, true) + v.getUint16(lokalny + 28, true);
      const dane = new Uint8Array(buf, od, rozmiar);
      if (metoda !== 0 && metoda !== 8) throw new BladPliku("Nieobsługiwany zapis pliku.");
      return new TextDecoder().decode(metoda === 0 ? dane : await rozpakuj(dane));
    });
    p += 46 + dlNazwy + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return pliki;
}

const ZNAKI: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const odkoduj = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (c, k: string) =>
    k[0] === "#" ? String.fromCodePoint(Math.min(0x10ffff, k[1].toLowerCase() === "x" ? parseInt(k.slice(2), 16) : Number(k.slice(1)))) : (ZNAKI[k] ?? c)
  );
const atrybut = (znacznik: string, nazwa: string) => {
  const m = znacznik.match(new RegExp(`(?:^|\\s)${nazwa}="([^"]*)"`));
  return m ? odkoduj(m[1]) : null;
};
/** Tekst z fragmentów <t> (bez podpowiedzi fonetycznych). */
const teksty = (xml: string) =>
  [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => odkoduj(m[1])).join("");

type Format = "procent" | "data" | "czas" | null;

/** Excel zamienia „2:30” na godzinę, „8-10” na datę, a „75%” na 0,75 – odwracamy to według formatu komórki. */
function formaty(style: string): Format[] {
  const wlasne = new Map<number, string>();
  for (const m of style.matchAll(/<numFmt\s([^>]*?)\/?>/g)) wlasne.set(Number(atrybut(m[1], "numFmtId")), atrybut(m[1], "formatCode") ?? "");
  const xfs = style.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] ?? "";
  return [...xfs.matchAll(/<xf\s([^>]*?)\/?>/g)].map((m) => {
    const id = Number(atrybut(m[1], "numFmtId") ?? 0);
    if (id === 9 || id === 10) return "procent";
    if (id >= 14 && id <= 17) return "data";
    if ((id >= 18 && id <= 22) || (id >= 45 && id <= 47)) return "czas";
    const kod = (wlasne.get(id) ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, "").toLowerCase();
    if (!kod) return null;
    if (kod.includes("%")) return "procent";
    if (/[dy]/.test(kod)) return "data";
    if (/[hs]/.test(kod)) return "czas";
    if (/m/.test(kod)) return "data";
    return null;
  });
}

const zaokr = (x: number, m = 2) => String(Math.round(x * 10 ** m) / 10 ** m).replace(".", ",");

export function liczbaZKomorki(x: number, f: Format): string {
  if (f === "procent") return `${zaokr(x * 100, 1)}%`;
  if (f === "czas" && x >= 0 && x < 1) {
    const s = Math.round(x * 86400);
    const [g, m, sek] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
    // „2:30” wpisane jako przerwa Excel czyta jak 2 godz. 30 min
    return sek ? `${g ? `${g * 60 + m}` : m}:${String(sek).padStart(2, "0")}` : `${g}:${String(m).padStart(2, "0")}`;
  }
  if (f === "data" && x > 30000 && x < 80000) {
    const d = new Date(Math.round((x - 25569) * 86400000));
    return `${d.getUTCDate()}-${d.getUTCMonth() + 1}`;
  }
  return zaokr(x);
}

const nrKolumny = (adres: string) => [...adres.replace(/\d/g, "")].reduce((s, z) => s * 26 + z.charCodeAt(0) - 64, 0) - 1;

/** Hiperłącza arkusza: adres komórki → adres strony. */
function hiperlacza(xml: string, powiazania: string): Map<string, string> {
  const cele = new Map([...powiazania.matchAll(/<Relationship\s([^>]*?)\/?>/g)].map((m) => [atrybut(m[1], "Id"), atrybut(m[1], "Target") ?? ""]));
  const wynik = new Map<string, string>();
  for (const m of xml.matchAll(/<hyperlink\s([^>]*?)\/?>/g)) {
    const cel = cele.get(atrybut(m[1], "r:id")) ?? "";
    const komorka = (atrybut(m[1], "ref") ?? "").split(":")[0];
    if (komorka && /^https?:\/\//i.test(cel)) wynik.set(komorka, cel);
  }
  return wynik;
}

/** `wielolinijkowe` zachowuje podział na wiersze wewnątrz komórki, np. w dłuższych uwagach. */
function wierszeArkusza(xml: string, wspolne: string[], style: Format[], lacza: Map<string, string>, wielolinijkowe: boolean): Pick<Arkusz, "wiersze" | "linki"> {
  const wiersze: string[][] = [];
  const linki: string[][] = [];
  for (const w of xml.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)) {
    const wiersz: string[] = [];
    const adresy: string[] = [];
    let nast = 0;
    for (const k of w[1].matchAll(/<c((?:\s[^>]*?)?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const adres = atrybut(k[1], "r");
      const i = adres ? nrKolumny(adres) : nast;
      nast = i + 1;
      if (i < 0 || i >= MAKS_KOLUMN || !k[2]) continue;
      const typ = atrybut(k[1], "t");
      const v = k[2].match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)?.[1];
      let t = "";
      if (typ === "inlineStr") t = teksty(k[2]);
      else if (v === undefined) continue;
      else if (typ === "s") t = wspolne[Number(v)] ?? "";
      else if (typ === "e") t = "";
      else if (typ === "b") t = v === "1" ? "tak" : "nie";
      else if (typ === "str" || !Number.isFinite(Number(v))) t = odkoduj(v);
      else t = liczbaZKomorki(Number(v), style[Number(atrybut(k[1], "s") ?? 0)] ?? null);
      while (wiersz.length < i) wiersz.push("");
      wiersz[i] = (wielolinijkowe ? t.replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n") : t.replace(/\s+/g, " ")).trim();
      const formula = k[2].match(/<f(?:\s[^>]*)?>\s*HYPERLINK\(\s*(?:"|&quot;)(.*?)(?:"|&quot;)/i)?.[1];
      const link = (adres && lacza.get(adres)) || (formula && odkoduj(formula));
      if (link && /^https?:\/\//i.test(link)) adresy[i] = link;
    }
    if (wiersz.some(Boolean)) {
      wiersze.push(wiersz);
      linki.push(Array.from(adresy, (x) => x ?? ""));
    }
    if (wiersze.length >= MAKS_WIERSZY) break;
  }
  return { wiersze, linki };
}

export async function czytajXlsx(buf: ArrayBuffer, wielolinijkowe = false): Promise<Arkusz[]> {
  if (buf.byteLength > MAKS_PLIK) throw new BladPliku("Plik jest za duży (limit 5 MB).");
  const pliki = archiwum(buf);
  const czytaj = async (n: string) => (await pliki.get(n)?.()) ?? "";
  const [ksiega, powiazania, wsp, style] = await Promise.all([
    czytaj("xl/workbook.xml"),
    czytaj("xl/_rels/workbook.xml.rels"),
    czytaj("xl/sharedStrings.xml"),
    czytaj("xl/styles.xml"),
  ]);
  if (!ksiega) throw new BladPliku("To nie jest plik .xlsx.");
  const cele = new Map([...powiazania.matchAll(/<Relationship\s([^>]*?)\/?>/g)].map((m) => [atrybut(m[1], "Id"), atrybut(m[1], "Target") ?? ""]));
  const wspolne = [...wsp.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map((m) => teksty(m[1]));
  const f = formaty(style);
  const arkusze: Arkusz[] = [];
  for (const m of [...ksiega.matchAll(/<sheet\s([^>]*?)\/?>/g)].slice(0, 30)) {
    if ((atrybut(m[1], "state") ?? "visible") !== "visible") continue;
    const cel = cele.get(atrybut(m[1], "r:id")) ?? "";
    const sciezka = cel.startsWith("/") ? cel.slice(1) : `xl/${cel}`;
    const [xml, rel] = await Promise.all([czytaj(sciezka), czytaj(sciezka.replace(/([^/]+)$/, "_rels/$1.rels"))]);
    const tresc = wierszeArkusza(xml, wspolne, f, hiperlacza(xml, rel), wielolinijkowe);
    if (tresc.wiersze.length) arkusze.push({ nazwa: atrybut(m[1], "name") ?? "Arkusz", ...tresc });
  }
  if (!arkusze.length) throw new BladPliku("W pliku nie ma danych.");
  return arkusze;
}
