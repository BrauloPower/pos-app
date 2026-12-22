import { dodajDni, poniedzialek } from "@/lib/daty";
import { zlaOcena } from "@/lib/ocena";
import { procentyStref } from "./strefy-czas";

// Analiza zawodnika z twardych liczb: co mówią obciążenie, wellness i realizacja z ostatnich tygodni.
// Same reguły, bez AI – dane nie opuszczają aplikacji. Wynik to podpowiedź dla trenera, nie diagnoza.

export type Poziom = "alarm" | "uwaga" | "ok";
export type Zalecenie = "odpoczynek" | "mniej" | "utrzymaj" | "wiecej" | "brak-danych";

export interface Sygnal {
  obszar: "Obciążenie" | "Regeneracja" | "Zdrowie" | "Trening" | "Zawody";
  poziom: Poziom;
  tytul: string;
  liczby: string;
}

export interface Analiza {
  zalecenie: Zalecenie;
  tytul: string;
  uzasadnienie: string;
  tss: { od: number; do: number } | null; // propozycja na kolejny tydzień
  sygnaly: Sygnal[];
  braki: string[];
}

export interface DaneAnalizy {
  dzis: string;
  treningi: { day: string; tss: number | null; realizacja: number | null; rpe: number | null; odczucie: number | null; samopoczucie?: number | null; zmeczenie?: number | null; strefy?: number[] | null }[]; // strefy: sekundy w 1–7
  wellness: { day: string; hrv: number | null; tetno: number | null; sen: number | null; ctl: number | null; atl: number | null }[]; // sen w sekundach
  plan: { day: string; zrobiony: boolean }[];
  notatka: { week_start: string; wellbeing: number } | null;
  zawody: { name: string; day: string; priority: string | null }[];
  /** Czas w strefach 1–7: ostatnie 6 tygodni i 3 miesiące. */
  strefy?: { szesc: number[]; trzy: number[]; bezDanych: number; treningi: number } | null;
  progi: { hrv: number; sen: number; realizacja: number };
}

/** Progi startowe reguł. HRV, sen i realizacja pochodzą z Ustawień alertów. */
export const REGULY = {
  tetnoWyzej: 5, // ud./min powyżej normy
  przyrostCtl: 6, // CTL na tydzień
  tsbNisko: -25,
  tsbSwiezo: 10,
  lzejszyTydzien: 0.75, // tydzień ≤ 75% średniej = lżejszy
  tygodniBezOdpoczynku: 4,
  pominiete: 0.25, // część planu z 14 dni
  mocnyTydzien: 1.5, // czas w strefach 4–7 względem średniej z 5 wcześniejszych tygodni
  mocnyTydzienMin: 20 * 60, // i co najmniej tyle sekund więcej
};

export const NAZWA_ZALECENIA: Record<Zalecenie, string> = {
  odpoczynek: "Odpoczynek",
  mniej: "Mniejsze obciążenie",
  utrzymaj: "Utrzymaj obciążenie",
  wiecej: "Można zwiększyć",
  "brak-danych": "Za mało danych",
};

const liczby = (t: (number | null | undefined)[]) => t.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
const srednia = (t: number[]) => (t.length ? t.reduce((a, b) => a + b, 0) / t.length : null);
const z = (x: number, m = 0) => x.toFixed(m).replace(".", ",").replace("-", "−");
const zn = (x: number, m = 0) => `${x > 0 ? "+" : ""}${z(x, m)}`;
const godziny = (s: number) => {
  const m = Math.round(s / 60);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
};

export function analizuj(d: DaneAnalizy): Analiza {
  const sygnaly: Sygnal[] = [];
  const braki: string[] = [];
  const dodaj = (obszar: Sygnal["obszar"], poziom: Poziom, tytul: string, l: string) => sygnaly.push({ obszar, poziom, tytul, liczby: l });
  const w = [...d.wellness].sort((a, b) => a.day.localeCompare(b.day));
  const okres = <K extends "hrv" | "tetno" | "sen">(k: K, od: number, doDnia: number) =>
    liczby(w.filter((x) => x.day > dodajDni(d.dzis, -od) && x.day <= dodajDni(d.dzis, -doDnia)).map((x) => x[k]));

  // --- Obciążenie: pełne tygodnie pon–nd przed bieżącym ---
  const pon = poniedzialek(d.dzis);
  const tygodnie = [1, 2, 3, 4, 5, 6].map((i) => {
    const od = dodajDni(pon, -7 * i);
    return d.treningi.filter((t) => t.day >= od && t.day < dodajDni(od, 7)).reduce((s, t) => s + (t.tss ?? 0), 0);
  }); // [ostatni, przedostatni, …]
  const baza = srednia(tygodnie.slice(1, 5)) ?? 0;
  const maObciazenie = tygodnie.slice(0, 5).filter((x) => x > 0).length >= 3 && baza > 0;
  if (maObciazenie) {
    const zmiana = (tygodnie[0] / baza - 1) * 100;
    dodaj("Obciążenie", zmiana > 30 ? "uwaga" : "ok", zmiana > 30 ? "Ostatni tydzień dużo cięższy niż zwykle" : "Obciążenie ostatniego tygodnia", `${z(tygodnie[0])} TSS, średnia z 4 wcześniejszych ${z(baza)} (${zn(zmiana)}%)`);
    const lekki = tygodnie.findIndex((x, i) => {
      const sr = srednia(tygodnie.filter((_, j) => j !== i));
      return sr !== null && x <= sr * REGULY.lzejszyTydzien;
    });
    const bezOdpoczynku = lekki === -1 ? tygodnie.length : lekki;
    if (bezOdpoczynku >= REGULY.tygodniBezOdpoczynku) dodaj("Obciążenie", "uwaga", "Dawno nie było lżejszego tygodnia", `${lekki === -1 ? "co najmniej " : ""}${bezOdpoczynku} tyg. z rzędu bez odpoczynku`);
  } else braki.push("za mało tygodni z TSS");

  const forma = w.filter((x) => x.ctl !== null && x.day <= d.dzis);
  const ost = forma.at(-1);
  let tsb: number | null = null;
  if (ost && ost.ctl !== null) {
    const przed = forma.filter((x) => x.day <= dodajDni(ost.day, -7)).at(-1);
    if (przed && przed.ctl !== null) {
      const przyrost = ost.ctl - przed.ctl;
      if (przyrost > REGULY.przyrostCtl) dodaj("Obciążenie", "uwaga", "CTL rośnie bardzo szybko", `${zn(przyrost, 1)} w 7 dni (CTL ${z(ost.ctl)})`);
    }
    if (ost.atl !== null) {
      tsb = ost.ctl - ost.atl;
      const p: Poziom = tsb < REGULY.tsbNisko ? "uwaga" : "ok";
      dodaj("Obciążenie", p, p === "uwaga" ? "Duże zmęczenie (TSB)" : tsb > REGULY.tsbSwiezo ? "Zawodnik świeży (TSB)" : "Forma w normie (TSB)", `TSB ${zn(tsb)}, CTL ${z(ost.ctl)}, ATL ${z(ost.atl)}`);
    }
  }

  // --- Intensywność: czas w strefach 4–7 w ostatnim tygodniu i rozkład na tle 3 miesięcy ---
  const suma = (t: number[]) => t.reduce((a, b) => a + b, 0);
  const strefyTygodnia = [1, 2, 3, 4, 5, 6].map((i) => {
    const od = dodajDni(pon, -7 * i);
    const t = d.treningi.filter((x) => x.strefy && x.day >= od && x.day < dodajDni(od, 7));
    return t.length ? { mocno: suma(t.map((x) => suma(x.strefy!.slice(3)))) } : null;
  });
  const wczesniej = strefyTygodnia.slice(1).filter((x) => x !== null);
  if (strefyTygodnia[0] && wczesniej.length >= 3) {
    const mocno = strefyTygodnia[0].mocno;
    const zwykle = srednia(wczesniej.map((x) => x.mocno)) ?? 0;
    const duzo = mocno > zwykle * REGULY.mocnyTydzien && mocno - zwykle >= REGULY.mocnyTydzienMin;
    dodaj("Obciążenie", duzo ? "uwaga" : "ok", duzo ? "Dużo więcej intensywności niż zwykle" : "Intensywność ostatniego tygodnia", `strefy 4–7: ${godziny(mocno)}, zwykle ${godziny(zwykle)} tygodniowo`);
  }
  if (d.strefy && suma(d.strefy.szesc) > 0) {
    const grupy = (s: number[]) => {
      const p = procentyStref(s);
      return [suma(p.slice(0, 2)), suma(p.slice(2, 4)), suma(p.slice(4))];
    };
    const [teraz, tlo] = [grupy(d.strefy.szesc), grupy(d.strefy.trzy)];
    const roznica = teraz[0] - tlo[0];
    const opis = (g: number[]) => g.map((x) => `${z(x)}%`).join(" / ");
    dodaj(
      "Trening",
      "ok",
      roznica <= -5 ? "Mniej spokojnego treningu niż w 3 miesiącach" : roznica >= 5 ? "Więcej spokojnego treningu niż w 3 miesiącach" : "Rozkład stref podobny jak w 3 miesiącach",
      `strefy 1–2 / 3–4 / 5–7: ${opis(teraz)} (6 tyg.), ${opis(tlo)} (3 mies.)`
    );
    if (d.strefy.bezDanych) braki.push(`strefy z ${d.strefy.bezDanych} z ${d.strefy.treningi} treningów (6 tyg.)`);
  } else braki.push("czas w strefach");

  // --- Regeneracja: ostatnie dni względem własnej normy z 28 wcześniejszych ---
  const normaHrv = okres("hrv", 35, 7);
  const hrv7 = srednia(okres("hrv", 7, 0));
  const hrv3 = srednia(okres("hrv", 3, 0));
  const nHrv = normaHrv.length >= 7 ? srednia(normaHrv) : null;
  let hrvSpadek3 = false;
  if (nHrv && hrv7 !== null) {
    const zm = (hrv7 / nHrv - 1) * 100;
    hrvSpadek3 = hrv3 !== null && (hrv3 / nHrv - 1) * 100 < -d.progi.hrv;
    const nisko = zm < -d.progi.hrv;
    dodaj("Regeneracja", nisko ? "uwaga" : "ok", nisko ? "HRV poniżej normy" : "HRV w normie", `średnia 7 dni ${z(hrv7)} ms, norma ${z(nHrv)} ms (${zn(zm)}%)`);
  } else braki.push("HRV");

  const normaT = okres("tetno", 35, 7);
  const t3 = srednia(okres("tetno", 3, 0));
  const nT = normaT.length >= 7 ? srednia(normaT) : null;
  let tetnoWysoko = false;
  if (nT && t3 !== null) {
    tetnoWysoko = t3 - nT >= REGULY.tetnoWyzej;
    dodaj("Regeneracja", tetnoWysoko ? "uwaga" : "ok", tetnoWysoko ? "Tętno spoczynkowe podwyższone" : "Tętno spoczynkowe w normie", `średnia 3 dni ${z(t3)}, norma ${z(nT)} ud./min (${zn(t3 - nT)})`);
  } else braki.push("tętno spoczynkowe");

  const noce = okres("sen", 7, 0);
  const sen7 = srednia(noce);
  if (sen7 !== null && noce.length >= 3) {
    const krotkie = noce.filter((s) => s < d.progi.sen * 3600).length;
    const slabo = sen7 < d.progi.sen * 3600 || krotkie >= 3;
    dodaj("Regeneracja", slabo ? "uwaga" : "ok", slabo ? "Mało snu" : "Sen w normie", `średnio ${godziny(sen7)}, noce poniżej ${z(d.progi.sen, d.progi.sen % 1 ? 1 : 0)} h: ${krotkie} z ${noce.length}`);
  } else braki.push("sen");

  const mozliwaInfekcja = hrvSpadek3 && tetnoWysoko;
  if (mozliwaInfekcja) dodaj("Zdrowie", "alarm", "Możliwa infekcja lub przeciążenie", "od 3 dni HRV w dół i tętno spoczynkowe w górę – zapytaj zawodnika o samopoczucie");

  // --- Trening: 14 dni ---
  const od14 = dodajDni(d.dzis, -14);
  const t14 = d.treningi.filter((t) => t.day >= od14);
  const real = liczby(t14.map((t) => t.realizacja));
  const sr = srednia(real);
  if (sr !== null && real.length >= 2) {
    const slabo = sr < d.progi.realizacja;
    dodaj("Trening", slabo ? "uwaga" : "ok", slabo ? "Słaba realizacja treningów" : "Dobra realizacja treningów", `średnio ${z(sr)}% w 14 dni (${real.length} ${real.length < 5 ? "treningi" : "treningów"}), próg ${z(d.progi.realizacja)}%`);
  } else braki.push("realizacja planu");
  const plan14 = d.plan.filter((p) => p.day >= od14 && p.day < d.dzis);
  const pominiete = plan14.filter((p) => !p.zrobiony).length;
  if (pominiete >= 2 && pominiete / plan14.length >= REGULY.pominiete) dodaj("Trening", "uwaga", "Dużo pominiętych treningów", `${pominiete} z ${plan14.length} w 14 dni`);
  // Ocena z aplikacji (1–10) ma pierwszeństwo przed ogólnym samopoczuciem z intervals.icu
  const zle = t14.filter((t) => (t.samopoczucie ? false : (t.odczucie ?? 0) >= 4) || (t.rpe ?? 0) >= 9 || zlaOcena({ feel: t.samopoczucie ?? null, fatigue: t.zmeczenie ?? null })).length;
  if (zle >= 2) dodaj("Trening", "uwaga", "Zawodnik źle znosi treningi", `${zle} w 14 dni ze słabym samopoczuciem, skrajnym zmęczeniem lub RPE 9–10`);
  const [samop, zmecz] = [liczby(t14.map((t) => t.samopoczucie ?? null)), liczby(t14.map((t) => t.zmeczenie ?? null))];
  if (zle < 2 && samop.length >= 3 && zmecz.length >= 3) dodaj("Trening", "ok", "Oceny treningów od zawodnika", `średnio w 14 dni: samopoczucie ${z(srednia(samop)!, 1)}, zmęczenie ${z(srednia(zmecz)!, 1)} (skala 1–10)`);
  if (d.notatka && d.notatka.week_start >= dodajDni(pon, -7) && d.notatka.wellbeing <= 2) dodaj("Zdrowie", "uwaga", "Słabe samopoczucie w notatce tygodniowej", `${d.notatka.wellbeing}/5`);

  // --- Zawody w ciągu 14 dni ---
  const start = [...d.zawody].filter((r) => (r.priority === "A" || r.priority === "B") && r.day >= d.dzis && r.day <= dodajDni(d.dzis, 14)).sort((a, b) => a.day.localeCompare(b.day))[0];
  if (start) dodaj("Zawody", "ok", `Start ${start.priority}: ${start.name}`, `${start.day.split("-").reverse().slice(0, 2).join(".")} – uwzględnij zejście z obciążenia`);

  // --- Zalecenie ---
  const uwagi = sygnaly.filter((s) => s.poziom === "uwaga");
  const regeneracja = uwagi.filter((s) => s.obszar === "Regeneracja").length;
  const obciazenie = uwagi.filter((s) => s.obszar === "Obciążenie").length;
  const maWellness = nHrv !== null || nT !== null || sen7 !== null;
  const wybor = (): [Zalecenie, string] => {
    if (mozliwaInfekcja) return ["odpoczynek", "HRV i tętno spoczynkowe jednocześnie odbiegają od normy. Odpuść intensywność do wyjaśnienia."];
    if (!maObciazenie) return ["brak-danych", "Potrzebne są co najmniej 3 tygodnie treningów z TSS."];
    if (regeneracja >= 2 && obciazenie >= 1) return ["odpoczynek", "Obciążenie jest wysokie, a regeneracja nie nadąża."];
    if (uwagi.length >= 3 || (regeneracja >= 1 && obciazenie >= 1)) return ["mniej", `Kilka sygnałów naraz: ${uwagi.map((s) => s.tytul.charAt(0).toLowerCase() + s.tytul.slice(1)).join(", ")}.`];
    if (obciazenie >= 1 && uwagi.some((s) => s.tytul.startsWith("Dawno"))) return ["mniej", "Czas na lżejszy tydzień, choć regeneracja nie pokazuje problemu."];
    if (uwagi.length) return ["utrzymaj", `Do obserwacji: ${uwagi.map((s) => s.tytul.charAt(0).toLowerCase() + s.tytul.slice(1)).join(", ")}.`];
    if (start) return ["utrzymaj", "Liczby są dobre, ale zbliża się start – nie dokładaj."];
    if (!maWellness) return ["utrzymaj", "Obciążenie wygląda dobrze, ale brakuje danych o regeneracji, żeby je zwiększać."];
    return ["wiecej", "Regeneracja i realizacja są w normie, zmęczenie nie jest duże."];
  };
  const [zalecenie, uzasadnienie] = wybor();
  const odniesienie = srednia(tygodnie.slice(0, 4).filter((x) => x > 0)) ?? 0;
  const zakres = { odpoczynek: [0.4, 0.6], mniej: [0.7, 0.85], utrzymaj: [0.95, 1.05], wiecej: [1.05, 1.1], "brak-danych": null }[zalecenie];
  const kolejnosc: Record<Poziom, number> = { alarm: 0, uwaga: 1, ok: 2 };
  return {
    zalecenie,
    tytul: NAZWA_ZALECENIA[zalecenie],
    uzasadnienie,
    tss: maObciazenie && zakres ? { od: Math.round((odniesienie * zakres[0]) / 5) * 5, do: Math.round((odniesienie * zakres[1]) / 5) * 5 } : null,
    sygnaly: sygnaly.sort((a, b) => kolejnosc[a.poziom] - kolejnosc[b.poziom]),
    braki,
  };
}
