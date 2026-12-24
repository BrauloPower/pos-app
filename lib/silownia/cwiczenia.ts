// Biblioteka ćwiczeń siłowych: typy, nazwy i sprawdzanie danych przed zapisem.

export type GrupaProgresji = "gorna" | "dolna" | "brak";

export interface Cwiczenie {
  id: string;
  /** nazwa angielska */
  name: string;
  /** polskie tłumaczenie, pokazywane w nawiasie */
  name_pl: string | null;
  video_url: string | null;
  muscle_group: string | null;
  equipment: string | null;
  technique: string | null;
  progression_group: GrupaProgresji;
  easier_exercise_id: string | null;
  harder_exercise_id: string | null;
  archived_at: string | null;
}

export const POLA_CWICZENIA = "id, name, name_pl, video_url, muscle_group, equipment, technique, progression_group, easier_exercise_id, harder_exercise_id, archived_at";

export const GRUPY_PROGRESJI: { kod: GrupaProgresji; nazwa: string }[] = [
  { kod: "gorna", nazwa: "Górna część ciała" },
  { kod: "dolna", nazwa: "Dolna część ciała" },
  { kod: "brak", nazwa: "Bez podpowiedzi" },
];

/** Tylko podpowiedzi w polach – trener może wpisać cokolwiek innego. */
export const PODPOWIEDZI_PARTII = ["Nogi", "Pośladki", "Plecy", "Klatka", "Barki", "Ramiona", "Brzuch i core", "Całe ciało", "Mobilność"];
export const PODPOWIEDZI_SPRZETU = ["Masa ciała", "Sztanga", "Hantle", "Kettlebell", "Guma", "Wyciąg", "Maszyna", "Ławka", "TRX", "Piłka"];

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
  muscle_group: string;
  equipment: string;
  technique: string;
  progression_group: string;
  easier_exercise_id: string;
  harder_exercise_id: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const poprawneId = (t: unknown): t is string => typeof t === "string" && UUID.test(t);

type Wiersz = Omit<Cwiczenie, "id" | "archived_at">;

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
      muscle_group: tekst(d.muscle_group, 60),
      equipment: tekst(d.equipment, 60),
      technique: technique || null,
      progression_group: GRUPY_PROGRESJI.some((g) => g.kod === d.progression_group) ? (d.progression_group as GrupaProgresji) : "brak",
      easier_exercise_id: easier,
      harder_exercise_id: harder,
    },
  };
}
