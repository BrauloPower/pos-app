// Podgląd rozliczenia wpłaty – te same zasady co funkcja rozlicz_saldo w bazie:
// od najstarszej opłaty, także częściowo, a nadwyżka zostaje jako nadpłata.

export interface OtwartaOplata {
  id: string;
  title: string;
  due_date: string;
  zostalo: number;
}

const gr = (x: number) => Math.round(x * 100);

/** Kwota wpisana ręcznie: „1 200,50”, „1200.5”, „1200 zł”. Zwraca null, gdy to nie jest kwota. */
export function czytajKwote(tekst: string): number | null {
  const t = tekst.replace(/[\s\u00a0]/g, "").replace(/zł$/i, "").replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return null;
  const k = Number(t);
  return k > 0 ? k : null;
}

export function rozdziel(otwarte: OtwartaOplata[], kwota: number, nadplata = 0): { pozycje: (OtwartaOplata & { pokryte: number; zostanie: number })[]; nadplata: number } {
  let wolne = gr(kwota) + gr(nadplata);
  const pozycje = [];
  for (const o of [...otwarte].sort((a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0))) {
    if (wolne <= 0) break;
    const x = Math.min(wolne, gr(o.zostalo));
    if (x <= 0) continue;
    wolne -= x;
    pozycje.push({ ...o, pokryte: x / 100, zostanie: (gr(o.zostalo) - x) / 100 });
  }
  return { pozycje, nadplata: wolne / 100 };
}
