// Daty w strefie Europe/Warsaw, jako tekst RRRR-MM-DD (bez przesunięć stref).

export const STREFA = "Europe/Warsaw";

export function dzisiaj(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: STREFA, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date()
  );
}

export function dodajDni(dzien: string, n: number): string {
  const d = new Date(dzien + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Poniedziałek tygodnia, w którym jest `dzien`. */
export function poniedzialek(dzien: string): string {
  const d = new Date(dzien + "T12:00:00Z");
  const dzienTyg = d.getUTCDay() || 7;
  return dodajDni(dzien, 1 - dzienTyg);
}

export function roznicaDni(a: string, b: string): number {
  return Math.round((new Date(b + "T12:00:00Z").getTime() - new Date(a + "T12:00:00Z").getTime()) / 86400000);
}

export function dniTygodnia(pon: string): string[] {
  return Array.from({ length: 7 }, (_, i) => dodajDni(pon, i));
}

const KROTKIE = ["nd", "pn", "wt", "śr", "cz", "pt", "sb"];
export function krotkiDzien(dzien: string): string {
  return KROTKIE[new Date(dzien + "T12:00:00Z").getUTCDay()];
}

export function dataPL(dzien: string, opcje: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }): string {
  return new Date(dzien + "T12:00:00Z").toLocaleDateString("pl-PL", { timeZone: "UTC", ...opcje });
}

export function numerTygodnia(dzien: string): number {
  const t = new Date(dzien + "T12:00:00Z");
  const dt = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dt);
  const pocz = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - pocz.getTime()) / 86400000 + 1) / 7);
}
