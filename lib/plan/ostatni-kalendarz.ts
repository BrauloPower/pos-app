// Ostatnio otwarty kalendarz (zawodnik i tydzień), żeby po wyjściu do biblioteki lub innej zakładki
// wrócić do tego samego planu, a nie do pierwszego zawodnika z listy.

export const CIASTKO_KALENDARZA = "kalendarz";
const GODZINY = 12;

export function ciastkoKalendarza(zawodnikId: string, tydzien: string): string {
  return `${CIASTKO_KALENDARZA}=${zawodnikId}_${tydzien}; path=/trener; max-age=${GODZINY * 3600}; samesite=lax`;
}

export function czytajKalendarz(wartosc: string | undefined): { z: string; w: string } | null {
  const m = /^([0-9a-f-]{36})_(\d{4}-\d{2}-\d{2})$/.exec(wartosc ?? "");
  return m ? { z: m[1], w: m[2] } : null;
}
