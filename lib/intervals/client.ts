import "server-only";

// Klient API intervals.icu (klucz API trenera, Basic auth: API_KEY:<klucz>).
// Limity: 10 zapytań/s z jednego IP, 2 500 / 15 min, 5 000 / dzień – stąd kolejka i ponawianie po 429.

const BASE = "https://intervals.icu/api/v1";
type Json = Record<string, unknown>;

export class BladIntervals extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
  }
}

export class IntervalsClient {
  zapytania = 0;
  private ostatnie = 0;

  constructor(private klucz: string) {}

  private async czekajNaKolejke() {
    const odstep = 120; // ms – poniżej 10/s
    const teraz = Date.now();
    const czekaj = this.ostatnie + odstep - teraz;
    if (czekaj > 0) await new Promise((r) => setTimeout(r, czekaj));
    this.ostatnie = Date.now();
  }

  get<T = unknown>(sciezka: string, params: Record<string, string | number | boolean | undefined> = {}): Promise<T> {
    return this.zapytanie<T>("GET", sciezka, params);
  }

  async zapytanie<T = unknown>(
    metoda: "GET" | "POST" | "PUT" | "DELETE",
    sciezka: string,
    params: Record<string, string | number | boolean | undefined> = {},
    cialo?: unknown
  ): Promise<T> {
    const url = new URL(BASE + sciezka);
    for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));

    for (let proba = 0; proba < 4; proba++) {
      await this.czekajNaKolejke();
      this.zapytania++;
      const odp = await fetch(url, {
        method: metoda,
        headers: {
          Authorization: "Basic " + Buffer.from(`API_KEY:${this.klucz}`).toString("base64"),
          Accept: "application/json",
          "User-Agent": "PowerOfScience-App/1.0 (+https://powerofscience.pl)",
          ...(cialo !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: cialo !== undefined ? JSON.stringify(cialo) : undefined,
        cache: "no-store",
      });
      if (odp.status === 429) {
        const sek = Number(odp.headers.get("Retry-After") ?? "5");
        await new Promise((r) => setTimeout(r, Math.min(Math.max(sek, 1), 30) * 1000));
        continue;
      }
      if (!odp.ok) {
        const tekst = await odp.text().catch(() => "");
        throw new BladIntervals(`intervals.icu ${odp.status}: ${tekst.slice(0, 200)}`, odp.status);
      }
      const tekst = await odp.text();
      return (tekst ? JSON.parse(tekst) : null) as T;
    }
    throw new BladIntervals("intervals.icu: przekroczony limit zapytań", 429);
  }

  /** Profil właściciela klucza (trenera). */
  ja() {
    return this.get<Json>("/athlete/0");
  }

  /** Zawodnicy, którzy przyjęli trenera (id i nazwa). */
  async zawodnicy(): Promise<{ id: string; name: string }[]> {
    const dane = await this.get<unknown>("/athlete/0/athlete-summary.json");
    const lista = Array.isArray(dane) ? (dane as Json[]) : [];
    const wynik = new Map<string, string>();
    for (const w of lista) {
      const id = String(w.athlete_id ?? w.id ?? "");
      const nazwa = String(w.athlete_name ?? w.name ?? "");
      if (id && id !== "0") wynik.set(id, nazwa);
    }
    return [...wynik].map(([id, name]) => ({ id, name }));
  }

  profil(id: string) {
    return this.get<Json>(`/athlete/${encodeURIComponent(id)}`);
  }

  aktywnosci(id: string, oldest: string, newest: string) {
    return this.get<Json[]>(`/athlete/${encodeURIComponent(id)}/activities`, { oldest, newest });
  }

  aktywnosc(activityId: string) {
    return this.get<Json>(`/activity/${encodeURIComponent(activityId)}`, { intervals: true });
  }

  async przebiegi(activityId: string): Promise<Record<string, number[]>> {
    const dane = await this.get<unknown>(`/activity/${encodeURIComponent(activityId)}/streams.json`, {
      types: "time,watts,heartrate,velocity_smooth,cadence,distance",
    });
    const wynik: Record<string, number[]> = {};
    if (Array.isArray(dane)) {
      for (const s of dane as Json[]) {
        if (typeof s.type === "string" && Array.isArray(s.data)) wynik[s.type] = s.data as number[];
      }
    }
    return wynik;
  }

  /** Sama moc co 1 s od startu (przerwy w zapisie = 0). Pusta tablica, gdy plik nie ma mocy. */
  async mocCoSekunde(activityId: string): Promise<number[]> {
    const dane = await this.get<unknown>(`/activity/${encodeURIComponent(activityId)}/streams.json`, { types: "time,watts" });
    let czas: number[] = [];
    let moc: number[] = [];
    if (Array.isArray(dane)) {
      for (const s of dane as Json[]) {
        if (s.type === "time" && Array.isArray(s.data)) czas = s.data as number[];
        if (s.type === "watts" && Array.isArray(s.data)) moc = s.data as number[];
      }
    }
    if (!moc.length) return [];
    if (czas.length !== moc.length) czas = moc.map((_, i) => i);
    const t0 = czas[0] ?? 0;
    const n = Math.min(Math.round((czas[czas.length - 1] ?? 0) - t0) + 1, 20 * 3600);
    if (n <= 0) return [];
    const wynik = new Array<number>(n).fill(0);
    for (let i = 0; i < moc.length; i++) {
      const k = Math.round(czas[i] - t0);
      const w = moc[i];
      if (k >= 0 && k < n && typeof w === "number" && Number.isFinite(w)) wynik[k] = Math.max(0, Math.min(2500, Math.round(w)));
    }
    return wynik;
  }

  wellness(id: string, oldest: string, newest: string) {
    return this.get<Json[]>(`/athlete/${encodeURIComponent(id)}/wellness`, { oldest, newest });
  }

  plan(id: string, oldest: string, newest: string) {
    return this.get<Json[]>(`/athlete/${encodeURIComponent(id)}/events`, {
      oldest,
      newest,
      category: "WORKOUT",
      resolve: true,
    });
  }
}

export type WydarzenieDoWysylki = {
  external_id: string;
  category: "WORKOUT";
  start_date_local: string;
  type: string;
  name: string;
  description: string;
  /** Tylko gdy trener wpisał czas / TSS ręcznie (np. siłownia). */
  moving_time?: number;
  icu_training_load?: number;
};

export function wyslijPlan(klient: IntervalsClient, athleteId: string, wydarzenia: WydarzenieDoWysylki[]) {
  return klient.zapytanie<Json[]>("POST", `/athlete/${encodeURIComponent(athleteId)}/events/bulk`, { upsert: true }, wydarzenia);
}

export function usunWydarzenie(klient: IntervalsClient, athleteId: string, eventId: string) {
  return klient.zapytanie("DELETE", `/athlete/${encodeURIComponent(athleteId)}/events/${encodeURIComponent(eventId)}`);
}

export function intervalsSkonfigurowane(): boolean {
  return Boolean(process.env.INTERVALS_API_KEY);
}

export function klientIntervals(): IntervalsClient {
  const klucz = process.env.INTERVALS_API_KEY;
  if (!klucz) throw new Error("Brak INTERVALS_API_KEY w .env.local");
  return new IntervalsClient(klucz);
}
