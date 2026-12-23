// Wyliczanie wolnych terminów z wydarzeń Kalendarza Google.
// Zasada: wydarzenie „wolne” otwiera zapisy, „wolne: bikefitting” tylko na daną grupę usług,
// a każde inne wydarzenie w tym kalendarzu (rezerwacja, urlop, spotkanie) zajmuje czas.
const TZ = "Europe/Warsaw";
const MIN = 60000;

function przesuniecie(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
  }).formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

/** Północ danego dnia (RRRR-MM-DD) w Polsce jako czas UTC, także przy zmianie czasu. */
export function polnoc(data) {
  const utc = Date.parse(`${data}T00:00:00Z`);
  const t = utc - przesuniecie(utc);
  return utc - przesuniecie(t);
}

const czas = (x) => (x.dateTime ? Date.parse(x.dateTime) : polnoc(x.date));
const uprosc = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").trim();

export function podziel(wydarzenia, haslo) {
  const okna = [], zajete = [];
  for (const w of wydarzenia) {
    if (w.status === "cancelled" || !w.start || !w.end) continue;
    const z = { od: czas(w.start), do: czas(w.end) };
    const m = /^wolne\b\s*:?\s*(.*)$/.exec(uprosc(w.summary));
    if (!m) { zajete.push(z); continue; }
    if (!w.start.dateTime) continue; // „wolne” na cały dzień nie ma godzin, więc nie otwiera zapisów
    const tylko = m[1].split(/[,;+]/).map((x) => x.trim()).filter(Boolean);
    if (!tylko.length || tylko.includes(uprosc(haslo))) okna.push(z);
  }
  okna.sort((a, b) => a.od - b.od);
  const scalone = [];
  for (const o of okna) {
    const p = scalone[scalone.length - 1];
    if (p && o.od <= p.do) p.do = Math.max(p.do, o.do); else scalone.push({ ...o });
  }
  return { okna: scalone, zajete };
}

export function wolneTerminy({ okna, zajete, minuty, krok, odKiedy }) {
  const wynik = [];
  for (const o of okna)
    for (let t = o.od; t + minuty * MIN <= o.do; t += krok * MIN)
      if (t >= odKiedy && !zajete.some((z) => z.od < t + minuty * MIN && z.do > t)) wynik.push(t);
  return wynik;
}
