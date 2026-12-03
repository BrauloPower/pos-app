// Mapowanie odpowiedzi intervals.icu na wiersze bazy.
// API zmienia się z czasem, dlatego każde pole czytamy z kilku możliwych nazw.

type Json = Record<string, unknown>;

export function liczba(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function pole(o: Json, ...klucze: string[]): unknown {
  for (const k of klucze) if (o[k] !== undefined && o[k] !== null) return o[k];
  return null;
}

const num = (o: Json, ...k: string[]) => liczba(pole(o, ...k));
const txt = (o: Json, ...k: string[]) => {
  const v = pole(o, ...k);
  return v === null ? null : String(v);
};

/** "2026-12-01T07:30:00" → { start, day } */
function czasLokalny(o: Json, ...k: string[]) {
  const s = txt(o, ...k) ?? "";
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?))?/);
  if (!m) return null;
  return { start: `${m[1]}T${m[2] ?? "00:00:00"}`, day: m[1] };
}

export interface WierszAktywnosci {
  id: string;
  athlete_id: string;
  start_local: string;
  day: string;
  sport: string | null;
  name: string | null;
  description: string | null;
  moving_time: number | null;
  elapsed_time: number | null;
  distance: number | null;
  elevation_gain: number | null;
  training_load: number | null;
  power_load: number | null;
  hr_load: number | null;
  pace_load: number | null;
  trimp: number | null;
  intensity: number | null;
  avg_watts: number | null;
  np_watts: number | null;
  max_watts: number | null;
  kj: number | null;
  kj_above_ftp: number | null;
  calories: number | null;
  ftp: number | null;
  eftp: number | null;
  variability_index: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  lthr: number | null;
  decoupling: number | null;
  efficiency_factor: number | null;
  hrrc: number | null;
  avg_speed: number | null;
  gap_speed: number | null;
  avg_cadence: number | null;
  avg_stride: number | null;
  rpe: number | null;
  feel: number | null;
  ctl: number | null;
  atl: number | null;
  polarization: number | null;
  power_zone_times: unknown;
  hr_zone_times: unknown;
  pace_zone_times: unknown;
  paired_event_id: string | null;
}

export function mapujAktywnosc(a: Json, athleteId: string): WierszAktywnosci | null {
  const id = txt(a, "id");
  const czas = czasLokalny(a, "start_date_local", "start_date");
  if (!id || !czas) return null;
  const joules = num(a, "icu_joules", "joules");
  const joulesFtp = num(a, "icu_joules_above_ftp", "joules_above_ftp");
  const hrr = a.icu_hrr as Json | null | undefined;
  return {
    id,
    athlete_id: athleteId,
    start_local: czas.start,
    day: czas.day,
    sport: txt(a, "type"),
    name: txt(a, "name"),
    description: txt(a, "description"),
    moving_time: num(a, "moving_time", "icu_recording_time"),
    elapsed_time: num(a, "elapsed_time"),
    distance: num(a, "distance", "icu_distance"),
    elevation_gain: num(a, "total_elevation_gain"),
    training_load: num(a, "icu_training_load", "training_load"),
    power_load: num(a, "power_load", "icu_power_load"),
    hr_load: num(a, "hr_load", "icu_hr_load"),
    pace_load: num(a, "pace_load", "icu_pace_load"),
    trimp: num(a, "trimp", "icu_trimp"),
    intensity: num(a, "icu_intensity", "intensity"),
    avg_watts: num(a, "icu_average_watts", "average_watts"),
    np_watts: num(a, "icu_weighted_avg_watts", "weighted_average_watts"),
    max_watts: num(a, "max_watts", "icu_max_watts"),
    kj: joules === null ? null : joules / 1000,
    kj_above_ftp: joulesFtp === null ? null : joulesFtp / 1000,
    calories: num(a, "calories"),
    ftp: num(a, "icu_ftp"),
    eftp: num(a, "icu_eftp", "icu_pm_ftp", "icu_rolling_ftp"),
    variability_index: num(a, "icu_variability_index", "variability_index"),
    avg_hr: num(a, "average_heartrate", "icu_average_hr"),
    max_hr: num(a, "max_heartrate", "icu_max_hr"),
    lthr: num(a, "lthr", "icu_lthr"),
    decoupling: num(a, "decoupling", "icu_decoupling"),
    efficiency_factor: num(a, "icu_efficiency_factor", "efficiency_factor"),
    hrrc: hrr && typeof hrr === "object" ? liczba(hrr.hrr) : num(a, "hrrc"),
    avg_speed: num(a, "average_speed", "icu_average_speed"),
    gap_speed: num(a, "gap", "icu_gap", "gap_speed"),
    avg_cadence: num(a, "average_cadence", "icu_average_cadence"),
    avg_stride: num(a, "average_stride", "icu_average_stride"),
    rpe: num(a, "icu_rpe", "perceived_exertion", "rpe"),
    feel: num(a, "feel", "icu_feel"),
    ctl: num(a, "icu_ctl"),
    atl: num(a, "icu_atl"),
    polarization: num(a, "polarization_index", "icu_polarization_index"),
    power_zone_times: pole(a, "icu_zone_times"),
    hr_zone_times: pole(a, "icu_hr_zone_times"),
    pace_zone_times: pole(a, "pace_zone_times", "gap_zone_times"),
    paired_event_id: txt(a, "paired_event_id"),
  };
}

export interface WierszWellness {
  athlete_id: string;
  day: string;
  hrv: number | null;
  resting_hr: number | null;
  sleep_secs: number | null;
  sleep_score: number | null;
  sleep_quality: number | null;
  weight: number | null;
  fatigue: number | null;
  soreness: number | null;
  stress: number | null;
  mood: number | null;
  motivation: number | null;
  readiness: number | null;
  menstrual_phase: string | null;
  ctl: number | null;
  atl: number | null;
  ramp_rate: number | null;
  comments: string | null;
}

export function mapujWellness(w: Json, athleteId: string, zgodaCykl: boolean): WierszWellness | null {
  const day = txt(w, "id", "date");
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return {
    athlete_id: athleteId,
    day,
    hrv: num(w, "hrv"),
    resting_hr: num(w, "restingHR"),
    sleep_secs: num(w, "sleepSecs"),
    sleep_score: num(w, "sleepScore"),
    sleep_quality: num(w, "sleepQuality"),
    weight: num(w, "weight"),
    fatigue: num(w, "fatigue"),
    soreness: num(w, "soreness"),
    stress: num(w, "stress"),
    mood: num(w, "mood"),
    motivation: num(w, "motivation"),
    readiness: num(w, "readiness"),
    menstrual_phase: zgodaCykl ? txt(w, "menstrualPhase", "menstrualPhasePredicted") : null,
    ctl: num(w, "ctl"),
    atl: num(w, "atl"),
    ramp_rate: num(w, "rampRate"),
    comments: txt(w, "comments"),
  };
}

export interface WierszPlanu {
  id: string;
  athlete_id: string;
  day: string;
  sport: string | null;
  name: string | null;
  description: string | null;
  moving_time: number | null;
  training_load: number | null;
  workout_doc: unknown;
  paired_activity_id: string | null;
  external_id: string | null;
}

export function mapujPlan(e: Json, athleteId: string): WierszPlanu | null {
  const id = txt(e, "id");
  const czas = czasLokalny(e, "start_date_local");
  if (!id || !czas) return null;
  const doc = (e.workout_doc ?? null) as Json | null;
  return {
    id,
    athlete_id: athleteId,
    day: czas.day,
    sport: txt(e, "type"),
    name: txt(e, "name"),
    description: txt(e, "description"),
    moving_time: num(e, "moving_time") ?? (doc ? liczba(doc.duration) : null),
    training_load: num(e, "icu_training_load"),
    workout_doc: doc,
    paired_activity_id: txt(e, "paired_activity_id"),
    external_id: txt(e, "external_id"),
  };
}

/** Skrócona lista interwałów z aktywności (do tabeli w raporcie). */
export function mapujInterwaly(a: Json) {
  const lista = Array.isArray(a.icu_intervals) ? (a.icu_intervals as Json[]) : [];
  return lista.map((i) => ({
    start: liczba(i.start_index),
    end: liczba(i.end_index),
    type: txt(i, "type"),
    label: txt(i, "label"),
    moving_time: liczba(i.moving_time) ?? liczba(i.elapsed_time),
    distance: liczba(i.distance),
    avg_watts: liczba(i.average_watts),
    np_watts: liczba(i.weighted_average_watts),
    avg_hr: liczba(i.average_heartrate),
    max_hr: liczba(i.max_heartrate),
    avg_speed: liczba(i.average_speed),
    avg_cadence: liczba(i.average_cadence),
    decoupling: liczba(i.decoupling),
    zone: liczba(i.zone),
  }));
}

export type InterwalAktywnosci = ReturnType<typeof mapujInterwaly>[number];
