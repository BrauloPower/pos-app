// Biblioteka ćwiczeń siłowych: typy, nazwy i sprawdzanie danych przed zapisem.

export type GrupaProgresji = "gorna" | "dolna" | "brak";

export interface Cwiczenie {
  id: string;
  /** nazwa angielska */
  name: string;
  /** polskie tłumaczenie, pokazywane w nawiasie */
  name_pl: string | null;
  video_url: string | null;
  /** film 3D w prywatnym magazynie „cwiczenia” */
  animation_path: string | null;
  /** autor i licencja filmu 3D, drobnym drukiem pod filmem */
  animation_credit: string | null;
  primary_muscles: string[];
  secondary_muscles: string[];
  mistakes: string | null;
  muscle_group: string | null;
  equipment: string | null;
  technique: string | null;
  progression_group: GrupaProgresji;
  easier_exercise_id: string | null;
  harder_exercise_id: string | null;
  archived_at: string | null;
}

export const POLA_CWICZENIA = "id, name, name_pl, video_url, animation_path, animation_credit, primary_muscles, secondary_muscles, mistakes, muscle_group, equipment, technique, progression_group, easier_exercise_id, harder_exercise_id, archived_at";

export const GRUPY_PROGRESJI: { kod: GrupaProgresji; nazwa: string }[] = [
  { kod: "gorna", nazwa: "Górna część ciała" },
  { kod: "dolna", nazwa: "Dolna część ciała" },
  { kod: "brak", nazwa: "Bez podpowiedzi" },
];

/** Tylko podpowiedzi w polach – trener może wpisać cokolwiek innego. */
export const PODPOWIEDZI_PARTII = ["Nogi", "Pośladki", "Plecy", "Klatka", "Barki", "Ramiona", "Brzuch i core", "Całe ciało", "Mobilność"];
export const PODPOWIEDZI_SPRZETU = ["Masa ciała", "Sztanga", "Hantle", "Kettlebell", "Guma", "Wyciąg", "Maszyna", "Ławka", "TRX", "Piłka"];

export const PODPOWIEDZI_MIESNI = [
  "Czworogłowy uda",
  "Dwugłowy uda",
  "Pośladkowy wielki",
  "Pośladkowy średni",
  "Przywodziciele",
  "Łydka",
  "Zginacze biodra",
  "Prostowniki grzbietu",
  "Najszerszy grzbietu",
  "Czworoboczny",
  "Równoległoboczny",
  "Klatka piersiowa",
  "Naramienny",
  "Stożek rotatorów",
  "Biceps",
  "Triceps",
  "Przedramię",
  "Prosty brzucha",
  "Skośne brzucha",
  "Głębokie mięśnie brzucha",
];

export const MAKS_FILM = 30 * 1024 * 1024;
export const TYPY_FILMU: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm" };
/** Tylko ścieżki, które sami nadajemy: folder ćwiczenia i losowa nazwa. */
export const sciezkaFilmu = (id: string, sciezka: string): boolean =>
  sciezka.startsWith(`${id}/`) && /^[0-9a-f-]{36}\.(mp4|webm)$/.test(sciezka.slice(id.length + 1));
/** Końcówka ścieżki zmienia się z każdym nowym plikiem, więc przeglądarka nie pokaże starego filmu. */
export const adresFilmu = (c: { id: string; animation_path: string | null }): string | null =>
  c.animation_path ? `/api/film/${c.id}?v=${encodeURIComponent(c.animation_path.split("/").pop() ?? "")}` : null;

/** Tekst z adresami https zamienionymi na odnośniki (pokazujemy samą domenę). */
export function zOdnosnikami(t: string): { tekst: string; href?: string }[] {
  return t
    .split(/(https:\/\/[^\s<>"]+)/)
    .filter(Boolean)
    .map((x) => {
      if (!x.startsWith("https://")) return { tekst: x };
      try {
        return { tekst: new URL(x).hostname, href: x };
      } catch {
        return { tekst: x };
      }
    });
}

/** „Bulgarian Split Squat (przysiad bułgarski)” */
export const pelnaNazwa = (c: { name: string; name_pl?: string | null }): string => (c.name_pl ? `${c.name} (${c.name_pl})` : c.name);

/** Do wyszukiwania: bez wielkości liter i polskich znaków. */
export const uprosc = (t: string): string =>
  t
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const ID_FILMU = /^[\w-]{11}$/;

/** Porządkuje link do filmu. YouTube musi wskazywać konkretny film, inne strony muszą mieć https. */
export function linkFilmu(tekst: string): { url: string | null; blad?: string } {
  const t = tekst.trim();
  if (!t) return { url: null };
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return { url: null, blad: "To nie wygląda na link do filmu." };
  }
  u.protocol = "https:";
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  if (!host.includes(".") || u.username || u.password) return { url: null, blad: "To nie wygląda na link do filmu." };
  if (host !== "youtube.com" && host !== "youtu.be" && host !== "youtube-nocookie.com") {
    return u.href.length > 500 ? { url: null, blad: "Link jest za długi." } : { url: u.href };
  }
  const czesci = u.pathname.split("/").filter(Boolean);
  const id = host === "youtu.be" ? czesci[0] : ["shorts", "embed", "live", "v"].includes(czesci[0]) ? czesci[1] : u.searchParams.get("v");
  if (!id || !ID_FILMU.test(id)) return { url: null, blad: "Ten link YouTube nie prowadzi do konkretnego filmu. Skopiuj go przyciskiem „Udostępnij”." };
  const od = /^(\d+)s?$/.exec(u.searchParams.get("t") ?? u.searchParams.get("start") ?? "")?.[1];
  return { url: `https://www.youtube.com/watch?v=${id}${od && od !== "0" ? `&t=${od}s` : ""}` };
}

export interface DaneCwiczenia {
  id?: string | null;
  name: string;
  name_pl: string;
  video_url: string;
  animation_credit: string;
  muscle_group: string;
  equipment: string;
  technique: string;
  mistakes: string;
  primary_muscles: string[];
  secondary_muscles: string[];
  progression_group: string;
  easier_exercise_id: string;
  harder_exercise_id: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const poprawneId = (t: unknown): t is string => typeof t === "string" && UUID.test(t);

type Wiersz = Omit<Cwiczenie, "id" | "archived_at" | "animation_path">;

/** Lista mięśni bez pustych i powtórzonych, najwyżej 12. */
export function listaMiesni(v: unknown, bez: string[] = []): string[] {
  const byly = new Set(bez.map(uprosc));
  const wynik: string[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    const m = String(x ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (!m || byly.has(uprosc(m)) || wynik.length >= 12) continue;
    byly.add(uprosc(m));
    wynik.push(m);
  }
  return wynik;
}

/** Sprawdza formularz i zamienia go na wiersz do bazy. */
export function sprawdzCwiczenie(d: DaneCwiczenia): { wiersz?: Wiersz; blad?: string } {
  const tekst = (v: unknown, maks: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, maks) || null;
  const name = String(d.name ?? "").replace(/\s+/g, " ").trim();
  if (!name) return { blad: "Wpisz angielską nazwę ćwiczenia." };
  if (name.length > 120) return { blad: "Nazwa jest za długa (maks. 120 znaków)." };
  const pl = String(d.name_pl ?? "").replace(/\s+/g, " ").trim().replace(/^\((.*)\)$/, "$1").trim();
  if (pl.length > 120) return { blad: "Tłumaczenie jest za długie (maks. 120 znaków)." };
  const film = linkFilmu(String(d.video_url ?? ""));
  if (film.blad) return { blad: film.blad };
  const technique = String(d.technique ?? "").trim();
  if (technique.length > 2000) return { blad: "Opis techniki jest za długi (maks. 2000 znaków)." };
  const mistakes = String(d.mistakes ?? "").trim();
  if (mistakes.length > 2000) return { blad: "Opis błędów jest za długi (maks. 2000 znaków)." };
  const zrodlo = String(d.animation_credit ?? "").replace(/\s+/g, " ").trim();
  if (zrodlo.length > 400) return { blad: "Źródło filmu jest za długie (maks. 400 znaków)." };
  const glowne = listaMiesni(d.primary_muscles);
  const wariant = (v: unknown) => (poprawneId(v) ? v : null);
  const easier = wariant(d.easier_exercise_id);
  const harder = wariant(d.harder_exercise_id);
  if (d.id && (easier === d.id || harder === d.id)) return { blad: "Ćwiczenie nie może być własnym wariantem." };
  if (easier && easier === harder) return { blad: "Łatwiejszy i trudniejszy wariant to musi być inne ćwiczenie." };
  return {
    wiersz: {
      name,
      name_pl: pl && uprosc(pl) !== uprosc(name) ? pl : null,
      video_url: film.url,
      animation_credit: zrodlo || null,
      muscle_group: tekst(d.muscle_group, 60),
      equipment: tekst(d.equipment, 60),
      technique: technique || null,
      mistakes: mistakes || null,
      primary_muscles: glowne,
      secondary_muscles: listaMiesni(d.secondary_muscles, glowne),
      progression_group: GRUPY_PROGRESJI.some((g) => g.kod === d.progression_group) ? (d.progression_group as GrupaProgresji) : "brak",
      easier_exercise_id: easier,
      harder_exercise_id: harder,
    },
  };
}
