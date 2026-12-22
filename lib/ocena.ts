// Ocena treningu przez zawodnika: samopoczucie i zmęczenie 1–10 oraz krótki komentarz.

export interface Ocena {
  activity_id: string;
  feel: number | null; // samopoczucie na treningu, 10 = najlepsze
  fatigue: number | null; // zmęczenie po treningu, 10 = największe
  comment: string | null;
}

export const KOLUMNY_OCENY = "activity_id, feel, fatigue, comment";
export const MAKS_KOMENTARZ = 1000;
/** Okienko po mocnym treningu przypomina o ocenie przez tyle dni. */
export const DNI_OKIENKA = 3;

/** Ocena dołączona do treningu w zapytaniu `activity_feedback(...)` (jedna na trening). */
export function ocenaZ(a: { activity_feedback?: unknown }): Pick<Ocena, "feel" | "fatigue" | "comment"> | null {
  const o = Array.isArray(a.activity_feedback) ? a.activity_feedback[0] : a.activity_feedback;
  return (o as Ocena | null | undefined) ?? null;
}

/** Trening źle zniesiony: słabe samopoczucie albo skrajne zmęczenie. */
export const zlaOcena = (o: Pick<Ocena, "feel" | "fatigue"> | null | undefined) => (o?.feel ?? 10) <= 4 || (o?.fatigue ?? 0) >= 9;

/** Sprawdza dane z formularza. Zwraca wiersz do zapisu albo komunikat błędu. */
export function czytajOcene(d: { feel?: unknown; fatigue?: unknown; comment?: unknown }): { feel: number | null; fatigue: number | null; comment: string | null } | { blad: string } {
  const skala = (x: unknown) => (x === null || x === undefined || x === "" ? null : Number(x));
  const feel = skala(d.feel);
  const fatigue = skala(d.fatigue);
  for (const x of [feel, fatigue]) if (x !== null && !(Number.isInteger(x) && x >= 1 && x <= 10)) return { blad: "Wybierz wartość od 1 do 10." };
  const comment = String(d.comment ?? "").trim().slice(0, MAKS_KOMENTARZ) || null;
  if (feel === null && fatigue === null && !comment) return { blad: "Zaznacz ocenę albo napisz komentarz." };
  return { feel, fatigue, comment };
}

/** Najnowszy trening powyżej progu TSS, którego zawodnik jeszcze nie ocenił. */
export function doOceny<T extends { id: string; tss: number | null; start: string }>(treningi: T[], ocenione: Set<string>, prog: number): T | null {
  return [...treningi].sort((a, b) => b.start.localeCompare(a.start)).find((t) => (t.tss ?? 0) > prog && !ocenione.has(t.id)) ?? null;
}
