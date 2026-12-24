// Wyliczanie wolnych terminów z wydarzeń Kalendarza Google.
// Zasada: wydarzenie „wolne” to jeden termin o godzinie jego początku, „wolne: bikefitting” tylko na daną grupę usług.
// Krótkie wizyty dzielą to okno na kolejne terminy (3 h to dwie wizyty co 1,5 h). Dłuższa usługa może wyjść poza okno,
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
    const m = /^wolne\b\s*:?\s*(.*)$/.exec(uprosc(w.summary));
    if (!m) { zajete.push({ od: czas(w.start), do: czas(w.end) }); continue; }
    if (!w.start.dateTime) continue; // „wolne” na cały dzień nie ma godziny, więc nie otwiera zapisów
    const tylko = m[1].split(/[,;+]/).map((x) => x.trim()).filter(Boolean);
    if (!tylko.length || tylko.includes(uprosc(haslo))) okna.push({ od: czas(w.start), do: czas(w.end) });
  }
  return { okna, zajete };
}

/** Godziny zajęte w prywatnych kalendarzach prowadzących. Wpisy całodniowe to zwykle notatki i wyjazdy, więc nie blokują. */
export function zajeteGodziny(wydarzenia) {
  return wydarzenia
    .filter((w) => w.status !== "cancelled" && w.transparency !== "transparent" && w.start?.dateTime && w.end?.dateTime)
    .map((w) => ({ od: czas(w.start), do: czas(w.end) }));
}

const godzina = (ms) => new Intl.DateTimeFormat("pl-PL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(ms);

/** startDo: najpóźniejsza godzina rozpoczęcia (GG:MM), bo długa wizyta zaczęta później nie skończy się o rozsądnej porze. */
export function wolneTerminy({ okna, zajete, minuty, krotka, odKiedy, startDo = "24:00" }) {
  const starty = new Set();
  for (const o of okna) {
    starty.add(o.od);
    if (minuty <= krotka) for (let t = o.od + krotka * MIN; t + krotka * MIN <= o.do; t += krotka * MIN) starty.add(t);
  }
  return [...starty].sort((a, b) => a - b).filter((t) => t >= odKiedy && godzina(t) <= startDo && !zajete.some((z) => z.od < t + minuty * MIN && z.do > t));
}
