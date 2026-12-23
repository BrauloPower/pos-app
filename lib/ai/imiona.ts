// Do modelu nie wysyłamy imion i nazwisk: zamieniamy je (także odmienione) na „zawodnik”.
// To filtr słów, więc nie złapie zdrobnień innych niż odmiana (np. Wojtek zamiast Wojciech).

const PL: Record<string, string> = { ą: "ąa", ć: "ćc", ę: "ęe", ł: "łl", ń: "ńn", ó: "óo", ś: "śs", ź: "źz", ż: "żz" };
const KONCOWKI_KROTKIE = ["a", "y", "i", "ę", "e", "o", "ą", "u", "em", "ie", "om", "ów", "owi", "iem", "ami", "ach"];
const KONCOWKI = [...KONCOWKI_KROTKIE, "ej", "iej", "ego", "iego", "emu", "iemu", "im", "ym", "ich", "ych", "owie", "ka", "ki", "kę", "ką", "ek", "ku", "kiem", "kowi"];

const wzor = (s: string) =>
  [...s.toLowerCase()].map((c) => {
    const z = PL[c] ?? (/[a-z0-9]/.test(c) ? c : null);
    if (!z) return "[-' ]";
    return `[${z}${z.toUpperCase()}]`;
  }).join("");

function rdzenie(slowo: string): string[] {
  const s = slowo.toLowerCase();
  const w = [s];
  if (/[aeiouyąęó]$/.test(s)) w.push(s.slice(0, -1));
  // Marek → Mark-, Kupiec → Kupc-, Paweł → Pawł-
  const m = s.match(/^(.*[^aeiouyąęó])i?e([kcłlrń])$/);
  if (m) w.push(m[1] + m[2]);
  // Kowalska → Kowalsk-, Zieliński → Zielińsk-
  if (/(ski|cki|dzki)$/.test(s)) w.push(s.slice(0, -1));
  return [...new Set(w)].filter((x) => x.length >= 2);
}

export interface Osoba {
  first_name: string | null;
  last_name: string | null;
}

function wyrazenie(slowa: string[]): RegExp | null {
  const cz = slowa.flatMap((slowo) =>
    rdzenie(slowo).map((r) => {
      const krotkie = r.length < 4;
      const konc = (krotkie ? KONCOWKI_KROTKIE : KONCOWKI).map(wzor).sort((a, b) => b.length - a.length).join("|");
      // krótkie rdzenie (Ola, Jan) tylko wielką literą, żeby nie psuć zwykłych słów
      const poczatek = krotkie ? `[${(PL[r[0]] ?? r[0]).toUpperCase()}]${wzor(r.slice(1))}` : wzor(r);
      return `${poczatek}(?:${konc})?`;
    })
  );
  return cz.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${cz.join("|")})(?![\\p{L}\\p{N}])`, "gu") : null;
}

const czesci = (o: Osoba) => [o.first_name, o.last_name].flatMap((x) => (x ?? "").split(/[\s-]+/)).filter((x) => x.length >= 2);

/** Zwraca funkcję czyszczącą tekst z nazwisk. `glowna` to zawodnik, o którym jest rozmowa. */
export function usuwanieNazwisk(glowna: Osoba | null, pozostali: Osoba[] = []): (t: string) => string {
  const a = glowna ? wyrazenie(czesci(glowna)) : null;
  const wlasne = new Set(glowna ? czesci(glowna).map((x) => x.toLowerCase()) : []);
  const b = wyrazenie(pozostali.flatMap(czesci).filter((x) => !wlasne.has(x.toLowerCase())));
  return (t) => {
    let w = t;
    if (a) w = w.replace(a, "[zawodnik]").replace(/\[zawodnik\](?:\s+\[zawodnik\])+/g, "[zawodnik]");
    if (b) w = w.replace(b, "[inny zawodnik]").replace(/\[inny zawodnik\](?:\s+\[inny zawodnik\])+/g, "[inny zawodnik]");
    return w.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[e-mail]");
  };
}
