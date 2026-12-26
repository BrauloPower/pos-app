"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentProfile, imieNazwisko } from "@/lib/auth";
import { dataPL, dodajDni, dzisiaj } from "@/lib/daty";
import { powiadom } from "@/lib/push";
import { linkFilmu, pelnaNazwa, poprawneId, sprawdzCwiczenie, uprosc, type Cwiczenie } from "@/lib/silownia/cwiczenia";
import { zIdentyfikatorami, type PozycjaRozgrzewkiZPliku } from "@/lib/silownia/import";
import {
  bezId, brakujaceMaksima, dataSesji, koniecCyklu, listaSesji, MAKS_TYGODNI, nazwaTreningu, opisTreningu, porzadkujTempo, szacujMaks, zFormularza,
  type BladPola, type DaneWidoku, type PozycjaRozgrzewki, type Program, type ProgramForm, type Rozgrzewka, type Sesja,
} from "@/lib/silownia/programy";
import { daneWidoku, odswiezSesje, przyszleSesje, usunZPlanu, wczytajProgram } from "@/lib/silownia/programy-serwer";
import { createClient } from "@/lib/supabase/server";

// Akcje modułu siłowego dla trenera głównego i motorycznego. Zapytania idą na koncie
// zalogowanej osoby, więc RLS przepuszcza tylko przypisanych zawodników i własne szablony.

type Wynik = { ok?: string; blad?: string; id?: string };
const BRAK = { blad: "Brak uprawnień." };
const MAKS_POZYCJI = 30; // rozgrzewki
const DZIEN = /^\d{4}-\d{2}-\d{2}$/;

async function kadra() {
  const ja = await getCurrentProfile();
  return ja && ja.role !== "athlete" ? { ja, supabase: await createClient() } : null;
}
function odswiez() {
  for (const s of ["/trener/silownia", "/motoryczny/silownia", "/trener/kalendarz", "/motoryczny/kalendarz", "/zawodnik/plan"]) revalidatePath(s);
}
/** Komunikaty zgłoszone przez nasze funkcje w bazie są po polsku; pozostałych nie pokazujemy. */
const opis = (e: { code?: string; message?: string }, inny: string): string =>
  e.code === "P0001" && e.message ? e.message : e.code === "42501" ? "Nie masz dostępu do tego zawodnika albo programu." : inny;

const naglowek = (p: Pick<Program, "name" | "goal" | "notes" | "cycle_weeks">) => ({ name: p.name, goal: p.goal, notes: p.notes, cycle_weeks: p.cycle_weeks });
const pozycjaPlanu = (p: Pick<Program, "name" | "goal" | "cycle_weeks">, s: Sesja, tydzien: number, w: DaneWidoku) => ({
  name: nazwaTreningu(p.name, s.label),
  description: opisTreningu(p.goal, tydzien, p.cycle_weeks),
  exercises: listaSesji(s, tydzien, w),
});
const obciazenie = (s: Sesja) => ({ duration_secs: s.minutes ? s.minutes * 60 : null, tss_est: s.tss });

/* ------------------------------ Program ------------------------------ */

export async function zapiszProgram(f: ProgramForm): Promise<Wynik & { bledy?: BladPola[] }> {
  const k = await kadra();
  if (!k) return BRAK;
  const { supabase } = k;
  if ((f.id && !poprawneId(f.id)) || (f.athlete_id && !poprawneId(f.athlete_id))) return BRAK;
  const cycle_weeks = Math.round(Number(f.tygodni));
  if (!(cycle_weeks >= 1 && cycle_weeks <= MAKS_TYGODNI)) return { blad: `Cykl może mieć od 1 do ${MAKS_TYGODNI} tygodni.` };
  const { sesje, bledy } = zFormularza({ ...f, tygodni: cycle_weeks });
  if (bledy.length) return { blad: bledy[0].tekst, bledy };
  const dane = {
    name: f.name.trim().slice(0, 120),
    goal: f.goal.trim().slice(0, 500) || null,
    notes: f.notes.trim().slice(0, 4000) || null,
    cycle_weeks,
  };

  if (!f.id) {
    const { data, error } = await supabase.rpc("zapisz_program", { p: { ...dane, athlete_id: f.athlete_id, sesje } });
    if (error) return { blad: opis(error, "Nie udało się zapisać programu.") };
    odswiez();
    return { ok: "Zapisano.", id: data as string };
  }

  const byl = await wczytajProgram(supabase, f.id);
  if (!byl) return { blad: "Nie znaleziono programu." };
  let plan: unknown[] = [];
  let zbedne: Awaited<ReturnType<typeof przyszleSesje>> = [];
  if (byl.status === "aktywny" && byl.athlete_id) {
    // Trwający cykl: przyszłe sesje w kalendarzu dostają nową treść, a przeszłe zostają bez zmian
    const [wPlanie, widok] = await Promise.all([przyszleSesje(supabase, byl.sesje.map((s) => s.id!)), daneWidoku(supabase, [byl.athlete_id])]);
    const w = widok(byl.athlete_id);
    zbedne = wPlanie.filter((x) => x.program_week > cycle_weeks || !sesje.some((s) => s.id === x.program_session_id));
    plan = wPlanie
      .filter((x) => !zbedne.includes(x))
      .map((x) => {
        const nr = sesje.findIndex((s) => s.id === x.program_session_id);
        const s = sesje[nr];
        const stara = byl.sesje.find((y) => y.id === s.id);
        const inneObciazenie = stara?.minutes !== s.minutes || stara?.tss !== s.tss;
        const { name, description, exercises } = pozycjaPlanu(dane, s, x.program_week, w);
        // Nazwę, opis i obciążenie poprawione w kalendarzu nadpisujemy tylko wtedy, gdy zmieniły się w programie
        return {
          id: x.id,
          sesja: nr,
          exercises,
          ...(stara && name !== nazwaTreningu(byl.name, stara.label) ? { name } : {}),
          ...(description !== opisTreningu(byl.goal, x.program_week, byl.cycle_weeks) ? { description } : {}),
          ...(inneObciazenie ? obciazenie(s) : {}),
        };
      });
  }
  const { error } = await supabase.rpc("zapisz_program", { p: { id: f.id, updated_at: f.updated_at, ...dane, sesje, plan } });
  if (error) return { blad: opis(error, "Nie udało się zapisać programu.") };
  const u = await usunZPlanu(supabase, zbedne);
  odswiez();
  if (u.blad) return { blad: `Program jest zapisany. ${u.blad}`, id: f.id };
  const noweSesje = byl.status === "aktywny" && sesje.some((s) => !s.id);
  const dluzszy = byl.status === "aktywny" && cycle_weeks > byl.cycle_weeks;
  return {
    id: f.id,
    ok: ["Zapisano.", plan.length ? `Zaktualizowane sesje w kalendarzu: ${plan.length}.` : "", noweSesje || dluzszy ? "Nowe sesje dodasz do kalendarza w „Terminy”." : "", u.uwaga ?? ""].filter(Boolean).join(" "),
  };
}

/* ------------------------------ Import z Excela ------------------------------ */

export type CwiczenieDoImportu = Pick<Cwiczenie, "id" | "name" | "name_pl" | "video_url" | "archived_at">;

/** Biblioteka i rozgrzewki do porównania z plikiem. Sam plik czyta przeglądarka, więc nie trafia na serwer. */
export async function daneDoImportu(): Promise<{ cwiczenia: CwiczenieDoImportu[]; rozgrzewki: Rozgrzewka[] } | null> {
  const k = await kadra();
  if (!k) return null;
  const [{ data: cw, error }, { data: roz }] = await Promise.all([
    k.supabase.from("exercises").select("id, name, name_pl, video_url, archived_at").order("name"),
    k.supabase.from("warmup_templates").select("id, name, warmup_items(position, exercise_id, quantity, tempo, note)").order("name"),
  ]);
  if (error) return null;
  return {
    cwiczenia: (cw ?? []) as CwiczenieDoImportu[],
    rozgrzewki: (roz ?? []).map((r) => ({ id: r.id as string, name: r.name as string, moja: false, uzycia: 0, pozycje: (r.warmup_items ?? []) as unknown as PozycjaRozgrzewki[] })),
  };
}

export interface DaneImportu {
  /** w miejscu identyfikatora ćwiczenia stoi klucz z pliku */
  form: ProgramForm;
  /** `video_url` wypełniony tylko wtedy, gdy film ma trafić do biblioteki */
  cwiczenia: { klucz: string; id: string | null; name: string; name_pl: string; video_url: string }[];
  rozgrzewka: { id: string } | { name: string; pozycje: PozycjaRozgrzewkiZPliku[] } | null;
}
const NOWE = "00000000-0000-4000-8000-000000000000";
const PUSTE = { name_pl: "", animation_credit: "", muscle_group: "", equipment: "", technique: "", mistakes: "", primary_muscles: [], secondary_muscles: [], progression_group: "brak", easier_exercise_id: "", harder_exercise_id: "" };

type NowyWiersz = NonNullable<ReturnType<typeof sprawdzCwiczenie>["wiersz"]>;

/** Zapisuje zatwierdzony podgląd: brakujące ćwiczenia, rozgrzewkę i nowy program (szkic albo szablon). */
export async function importujProgram(d: DaneImportu): Promise<Wynik & { bledy?: BladPola[] }> {
  const k = await kadra();
  if (!k || d.form.id || (d.form.athlete_id && !poprawneId(d.form.athlete_id))) return BRAK;
  const { supabase, ja } = k;

  // Najpierw sprawdzamy wszystko, żeby nie zostawić w bazie połowy importu
  const tygodni = Math.round(Number(d.form.tygodni));
  if (!(tygodni >= 1 && tygodni <= MAKS_TYGODNI)) return { blad: `Cykl może mieć od 1 do ${MAKS_TYGODNI} tygodni.` };
  if (!d.form.sesje.length || d.form.sesje.some((s) => !s.pozycje.length)) return { blad: "Każda sesja musi mieć co najmniej jedno ćwiczenie." };
  if (d.cwiczenia.length > 400) return { blad: "W pliku jest za dużo ćwiczeń." };
  const nowe = new Map<string, NowyWiersz>();
  for (const c of d.cwiczenia) {
    if (c.id !== null) {
      if (!poprawneId(c.id)) return BRAK;
      continue;
    }
    const { wiersz, blad } = sprawdzCwiczenie({ ...PUSTE, name: c.name, name_pl: c.name_pl, video_url: c.video_url });
    if (!wiersz) return { blad: `Nowe ćwiczenie${c.name.trim() ? ` „${c.name.trim()}”` : ""}: ${blad}` };
    nowe.set(c.klucz, wiersz);
  }
  const proba = new Map(d.cwiczenia.map((c) => [c.klucz, c.id ?? NOWE]));
  const { bledy } = zFormularza(zIdentyfikatorami({ ...d.form, tygodni }, (x) => proba.get(x) ?? ""));
  if (bledy.length) return { blad: bledy[0].tekst, bledy };
  const roz = d.rozgrzewka;
  if (roz && "id" in roz && !poprawneId(roz.id)) return BRAK;
  if (roz && !("id" in roz) && (!roz.name.trim() || !roz.pozycje.length || roz.pozycje.some((p) => !proba.has(p.klucz)))) return { blad: "Wpisz nazwę rozgrzewki." };
  const [{ data: biblioteka, error: bladBiblioteki }, { data: osoba }] = await Promise.all([
    supabase.from("exercises").select("id, name, video_url, archived_at"),
    d.form.athlete_id ? supabase.from("profiles").select("id").eq("id", d.form.athlete_id).eq("role", "athlete").maybeSingle() : { data: null },
  ]);
  if (bladBiblioteki) return { blad: "Nie udało się wczytać biblioteki ćwiczeń. Spróbuj ponownie." };
  if (d.form.athlete_id && !osoba) return { blad: "Nie masz dostępu do tego zawodnika." };

  // Ćwiczenia: po nazwie, więc powtórzony import niczego nie dubluje
  const id = new Map<string, string>();
  const poNazwie = new Map((biblioteka ?? []).map((c) => [uprosc(c.name as string), c.id as string]));
  const doDodania = new Map<string, NowyWiersz>();
  for (const [klucz, w] of nowe) {
    const jest = poNazwie.get(uprosc(w.name));
    if (jest) id.set(klucz, jest);
    else doDodania.set(uprosc(w.name), w);
  }
  if (doDodania.size) {
    const { data, error } = await supabase.from("exercises").insert([...doDodania.values()].map((w) => ({ ...w, created_by: ja.id }))).select("id, name");
    if (error || !data) return { blad: opis(error ?? {}, "Nie udało się dodać nowych ćwiczeń. Nic nie zostało zapisane.") };
    for (const c of data) poNazwie.set(uprosc(c.name as string), c.id as string);
    for (const [klucz, w] of nowe) if (!id.has(klucz)) id.set(klucz, poNazwie.get(uprosc(w.name)) ?? "");
  }
  for (const c of d.cwiczenia) if (c.id) id.set(c.klucz, c.id);
  // Znane ćwiczenia: brakujący film z pliku i powrót z archiwum
  await Promise.all(
    d.cwiczenia.map(async (c) => {
      const b = (biblioteka ?? []).find((x) => x.id === id.get(c.klucz));
      const film = b && !b.video_url ? linkFilmu(c.video_url).url : null;
      if (b && (film || b.archived_at)) await supabase.from("exercises").update({ ...(film ? { video_url: film } : {}), ...(b.archived_at ? { archived_at: null } : {}) }).eq("id", b.id as string);
    })
  );

  let rozgrzewka = roz && "id" in roz ? roz.id : "";
  if (roz && !("id" in roz)) {
    const { data, error } = await supabase.rpc("zapisz_rozgrzewke", {
      p: {
        id: null,
        name: roz.name.trim().slice(0, 120),
        pozycje: roz.pozycje.slice(0, MAKS_POZYCJI).map((p) => ({ exercise_id: id.get(p.klucz), quantity: p.quantity.trim().slice(0, 30) || null, tempo: /^[0-9X]{4}$/.test(p.tempo) ? p.tempo : null, note: p.note.trim().slice(0, 500) || null })),
      },
    });
    if (error) return { blad: opis(error, "Nie udało się zapisać rozgrzewki. Program nie został utworzony.") };
    rozgrzewka = data as string;
  }
  const gotowy = zIdentyfikatorami({ ...d.form, tygodni, sesje: d.form.sesje.map((s) => ({ ...s, id: null, warmup_template_id: rozgrzewka })) }, (x) => id.get(x) ?? "");
  const w = await zapiszProgram(gotowy);
  if (!w.id && roz && !("id" in roz)) await supabase.from("warmup_templates").delete().eq("id", rozgrzewka);
  return w;
}

/** Kopia jako szablon (bez zawodnika) albo jako szkic dla zawodnika. */
export async function kopiujProgram(id: string, dla: string | null, nazwa: string): Promise<Wynik> {
  const k = await kadra();
  if (!k || !poprawneId(id) || (dla !== null && !poprawneId(dla))) return BRAK;
  const p = await wczytajProgram(k.supabase, id);
  if (!p) return { blad: "Nie znaleziono programu." };
  const name = nazwa.trim().slice(0, 120) || p.name;
  const { data, error } = await k.supabase.rpc("zapisz_program", {
    p: { ...naglowek(p), name, athlete_id: dla, source_template_id: p.athlete_id ? null : p.id, sesje: p.sesje.map(bezId) },
  });
  if (error) return { blad: opis(error, "Nie udało się skopiować programu.") };
  odswiez();
  return { ok: dla ? `Utworzono szkic „${name}”.` : `Utworzono szablon „${name}”.`, id: data as string };
}

export async function usunProgram(id: string): Promise<Wynik> {
  const k = await kadra();
  if (!k || !poprawneId(id)) return BRAK;
  const { data: p } = await k.supabase.from("programs").select("status, is_template").eq("id", id).maybeSingle();
  if (!p) return { blad: "Nie znaleziono programu." };
  if (!p.is_template && p.status !== "szkic") return { blad: "Usunąć można tylko szkic albo szablon. Trwający program zakończ." };
  const { data, error } = await k.supabase.from("programs").delete().eq("id", id).select("name");
  if (error || !data?.length) return { blad: "Nie udało się usunąć programu." };
  odswiez();
  return { ok: `Usunięto „${data[0].name}”.` };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;
/** Kończy program i usuwa z kalendarza niewykonane sesje od podanego dnia. */
async function zakoncz(supabase: Supabase, id: string, od: string): Promise<{ blad?: string; uwaga?: string; ile: number }> {
  const { data: ses } = await supabase.from("program_sessions").select("id").eq("program_id", id);
  const zbedne = await przyszleSesje(supabase, (ses ?? []).map((s) => s.id as string), od);
  const { data, error } = await supabase.from("programs").update({ status: "zakonczony" }).eq("id", id).select("id");
  if (error || !data?.length) return { blad: "Nie udało się zakończyć programu.", ile: 0 };
  return { ...(await usunZPlanu(supabase, zbedne)), ile: zbedne.length };
}
export async function zakonczProgram(id: string): Promise<Wynik> {
  const k = await kadra();
  if (!k || !poprawneId(id)) return BRAK;
  const w = await zakoncz(k.supabase, id, dzisiaj());
  odswiez();
  return w.blad ? { blad: w.blad } : { ok: ["Zakończono program.", w.ile ? `Usunięte sesje z kalendarza: ${w.ile}.` : "", w.uwaga ?? ""].filter(Boolean).join(" ") };
}

/* ------------------------------ Przypisanie i terminy ------------------------------ */

export interface TerminSesji {
  id: string;
  weekday: number;
  minutes: number | null;
  tss: number | null;
}
function zTerminami(sesje: Sesja[], terminy: TerminSesji[]): Sesja[] | null {
  const wynik: Sesja[] = [];
  for (const s of sesje) {
    const t = terminy.find((x) => x.id === s.id);
    const dobry = t && Number.isInteger(t.weekday) && t.weekday >= 1 && t.weekday <= 7;
    if (!dobry || (t.minutes !== null && !(t.minutes >= 5 && t.minutes <= 600)) || (t.tss !== null && !(t.tss >= 0 && t.tss <= 1000))) return null;
    wynik.push({ ...s, weekday: t.weekday, minutes: t.minutes === null ? null : Math.round(t.minutes), tss: t.tss === null ? null : Math.round(t.tss) });
  }
  return wynik;
}

/** Przypisuje program zawodnikom i wpisuje sesje do kalendarza. Szablon jest kopiowany, więc każdy dostaje własny program. */
export async function przypiszProgram(d: { program_id: string; zawodnicy: string[]; start: string; terminy: TerminSesji[]; zakonczPoprzednie: boolean }): Promise<Wynik> {
  const k = await kadra();
  if (!k || !poprawneId(d.program_id)) return BRAK;
  const { supabase } = k;
  const ids = [...new Set(d.zawodnicy)].filter(poprawneId).slice(0, 40);
  if (!ids.length) return { blad: "Wybierz co najmniej jednego zawodnika." };
  const dzis = dzisiaj();
  if (!DZIEN.test(d.start) || d.start > dodajDni(dzis, 365)) return { blad: "Wybierz datę startu." };
  const p = await wczytajProgram(supabase, d.program_id);
  if (!p) return { blad: "Nie znaleziono programu." };
  if (!p.sesje.length || p.sesje.some((s) => !s.pozycje.length)) return { blad: "Każda sesja programu musi mieć co najmniej jedno ćwiczenie." };
  if (koniecCyklu(d.start, p.cycle_weeks) < dzis) return { blad: "Ten cykl już by się skończył. Wybierz późniejszą datę startu." };
  const sesje = zTerminami(p.sesje, d.terminy);
  if (!sesje) return { blad: "Sprawdź dni, czas i TSS sesji." };

  const [{ data: osoby }, widok, { data: trwajace }] = await Promise.all([
    supabase.from("profiles").select("id, first_name, last_name, email").eq("role", "athlete").eq("is_active", true).in("id", ids),
    daneWidoku(supabase, ids),
    supabase.from("programs").select("id, athlete_id, start_date, cycle_weeks").eq("status", "aktywny").in("athlete_id", ids),
  ]);
  const wlasnySzkic = p.athlete_id !== null && p.status === "szkic";
  const gotowe: string[] = [];
  const bledy: string[] = [];
  const uwagi: string[] = [];
  const bezMaks = new Map<string, string[]>();
  for (const o of osoby ?? []) {
    const zawodnik = o.id as string;
    const nazwa = imieNazwisko(o as never);
    const w = widok(zawodnik);
    const ten = wlasnySzkic && p.athlete_id === zawodnik; // szkic tej osoby staje się programem, bez kopii
    const lista = ten ? sesje : sesje.map(bezId);
    const plan: Record<string, unknown>[] = [];
    for (let t = 1; t <= p.cycle_weeks; t++) {
      lista.forEach((s, nr) => {
        const day = dataSesji(d.start, t, s.weekday!);
        if (day >= dzis) plan.push({ sesja: nr, tydzien: t, day, ...pozycjaPlanu(p, s, t, w), ...obciazenie(s) });
      });
    }
    const { error } = await supabase.rpc("zapisz_program", {
      p: {
        ...(ten ? { id: p.id, updated_at: p.updated_at } : { athlete_id: zawodnik, source_template_id: p.athlete_id ? null : p.id }),
        ...naglowek(p), status: "aktywny", start_date: d.start, sesje: lista, plan,
      },
    });
    if (error) {
      bledy.push(`${nazwa}: ${opis(error, "nie udało się przypisać programu.")}`);
      continue;
    }
    gotowe.push(zawodnik);
    const brak = brakujaceMaksima(lista, w.maksima);
    if (brak.length) bezMaks.set(nazwa, brak.map((id) => pelnaNazwa(w.cwiczenia.get(id) ?? { name: "?" })));
    // poprzedni program kończymy dopiero, gdy nowy jest zapisany
    if (d.zakonczPoprzednie) {
      for (const t of (trwajace ?? []).filter((x) => x.athlete_id === zawodnik && x.id !== p.id && koniecCyklu(x.start_date as string, x.cycle_weeks as number) >= d.start)) {
        const z = await zakoncz(supabase, t.id as string, d.start > dzis ? d.start : dzis);
        if (z.blad || z.uwaga) uwagi.push(`${nazwa}: ${z.blad ?? z.uwaga}`);
      }
    }
  }
  if (sesje.some((s, i) => s.weekday !== p.sesje[i].weekday || s.minutes !== p.sesje[i].minutes || s.tss !== p.sesje[i].tss) && !p.athlete_id) {
    // szablon pamięta ostatnio wybrane dni, czas i TSS
    await Promise.all(sesje.map((s) => supabase.from("program_sessions").update({ weekday: s.weekday, minutes: s.minutes, tss: s.tss }).eq("id", s.id!)));
  }
  odswiez();
  if (gotowe.length) {
    after(() =>
      powiadom(gotowe, "plan", { title: "Nowy program siłowy", body: `${p.name}: start ${dataPL(d.start)}, ${p.cycle_weeks} tyg. Sesje są w Twoim planie.`, url: `/zawodnik/plan?w=${d.start}`, tag: `program-${d.start}` })
    );
  }
  const koncowka = [
    ...uwagi,
    bezMaks.size ? `Brakuje maksimum – ${[...bezMaks].map(([n, c]) => `${n}: ${c.join(", ")}`).join("; ")}. Do czasu wpisania zawodnik widzi same procenty.` : "",
  ].filter(Boolean);
  if (bledy.length) return { blad: [gotowe.length ? `Przypisano: ${gotowe.length}.` : "", ...bledy, ...koncowka].filter(Boolean).join(" ") };
  if (!gotowe.length) return { blad: "Nie znaleziono wybranych zawodników." };
  return { ok: [gotowe.length === 1 ? "Program przypisany, sesje są w kalendarzu." : `Program przypisany zawodnikom: ${gotowe.length}.`, ...koncowka].join(" ") };
}

/** Trwający program: nowe dni, czas i TSS przyszłych sesji. Brakujące sesje dodaje do kalendarza. */
export async function zmienTerminy(id: string, terminy: TerminSesji[]): Promise<Wynik> {
  const k = await kadra();
  if (!k || !poprawneId(id)) return BRAK;
  const { supabase } = k;
  const p = await wczytajProgram(supabase, id);
  if (!p?.athlete_id || p.status !== "aktywny" || !p.start_date) return { blad: "Terminy zmienisz tylko w trwającym programie." };
  const sesje = zTerminami(p.sesje, terminy);
  if (!sesje) return { blad: "Sprawdź dni, czas i TSS sesji." };
  const dzis = dzisiaj();
  const [{ data }, niezrobione, widok] = await Promise.all([
    supabase.from("plan_items").select("id, day, program_session_id, program_week").in("program_session_id", sesje.map((s) => s.id!)),
    przyszleSesje(supabase, sesje.map((s) => s.id!)),
    daneWidoku(supabase, [p.athlete_id]),
  ]);
  const doZmiany = new Set(niezrobione.map((x) => x.id));
  const w = widok(p.athlete_id);
  const plan: Record<string, unknown>[] = [];
  for (let t = 1; t <= p.cycle_weeks; t++) {
    sesje.forEach((s, nr) => {
      const jest = (data ?? []).find((x) => x.program_session_id === s.id && x.program_week === t);
      if (jest && !doZmiany.has(jest.id as string)) return; // zrobiona albo już minęła
      const day = dataSesji(p.start_date!, t, s.weekday!);
      if (day < dzis) return;
      plan.push({ ...(jest ? { id: jest.id } : { tydzien: t, ...pozycjaPlanu(p, s, t, w) }), sesja: nr, day, ...obciazenie(s) });
    });
  }
  const { error } = await supabase.rpc("zapisz_program", { p: { id, updated_at: p.updated_at, ...naglowek(p), sesje, plan } });
  if (error) return { blad: opis(error, "Nie udało się zmienić terminów.") };
  odswiez();
  return { ok: `Zapisano terminy. Sesje w kalendarzu: ${plan.length}.` };
}

export interface KontekstZawodnika {
  id: string;
  /** dzień → zaplanowany TSS */
  tss: Record<string, number>;
  zawody: { name: string; day: string; priority: string | null }[];
}
/** Zaplanowany TSS w pierwszym tygodniu cyklu i zawody w całym cyklu – do doboru dni sesji. */
export async function kontekstPrzypisania(zawodnicy: string[], start: string, tygodni: number): Promise<KontekstZawodnika[]> {
  const k = await kadra();
  const ids = [...new Set(zawodnicy)].filter(poprawneId).slice(0, 40);
  if (!k || !ids.length || !DZIEN.test(start) || !(tygodni >= 1 && tygodni <= MAKS_TYGODNI)) return [];
  const [{ data: obc }, { data: zawody }] = await Promise.all([
    k.supabase.rpc("load_by_day", { p_from: start, p_to: dodajDni(start, 6) }),
    k.supabase.from("races").select("athlete_id, name, day, priority").in("athlete_id", ids).gte("day", start).lte("day", koniecCyklu(start, tygodni)).order("day"),
  ]);
  return ids.map((id) => ({
    id,
    tss: Object.fromEntries(((obc ?? []) as { athlete_id: string; day: string; planned_load: number | null }[]).filter((o) => o.athlete_id === id && o.planned_load).map((o) => [o.day, Math.round(o.planned_load!)])),
    zawody: (zawody ?? []).filter((z) => z.athlete_id === id).map((z) => ({ name: z.name as string, day: z.day as string, priority: z.priority as string | null })),
  }));
}

/* ------------------------------ Rozgrzewki ------------------------------ */

export async function zapiszRozgrzewke(d: { id: string | null; name: string; pozycje: { exercise_id: string; quantity: string; tempo: string; note: string }[] }): Promise<Wynik> {
  const k = await kadra();
  if (!k || (d.id && !poprawneId(d.id))) return BRAK;
  const name = d.name.trim().slice(0, 120);
  if (!name) return { blad: "Wpisz nazwę rozgrzewki." };
  const pozycje = d.pozycje.slice(0, MAKS_POZYCJI).map((p) => ({ exercise_id: p.exercise_id, quantity: p.quantity.trim().slice(0, 30) || null, tempo: porzadkujTempo(p.tempo) || null, note: p.note.trim().slice(0, 500) || null }));
  if (!pozycje.length) return { blad: "Dodaj co najmniej jedno ćwiczenie." };
  if (pozycje.some((p) => !poprawneId(p.exercise_id))) return BRAK;
  if (pozycje.some((p) => p.tempo && p.tempo.length !== 4)) return { blad: "Tempo to 4 znaki, np. 3010 lub 30X1." };
  const { data, error } = await k.supabase.rpc("zapisz_rozgrzewke", { p: { id: d.id, name, pozycje } });
  if (error) return { blad: opis(error, "Nie udało się zapisać rozgrzewki.") };
  const ile = d.id ? await odswiezSesje(k.supabase, { rozgrzewka: d.id }) : 0;
  odswiez();
  return { ok: ile ? `Zapisano. Zaktualizowane sesje w kalendarzu: ${ile}.` : "Zapisano.", id: data as string };
}

export async function usunRozgrzewke(id: string): Promise<Wynik> {
  const k = await kadra();
  if (!k || !poprawneId(id)) return BRAK;
  const { data, error } = await k.supabase.from("warmup_templates").delete().eq("id", id).select("name");
  if (error) return { blad: error.code === "23503" ? "Ta rozgrzewka jest używana w programie, więc nie da się jej usunąć." : "Nie udało się usunąć rozgrzewki." };
  if (!data?.length) return { blad: "Nie możesz usunąć tej rozgrzewki." };
  odswiez();
  return { ok: `Usunięto „${data[0].name}”.` };
}

/* ------------------------------ Maksima ------------------------------ */

export async function zapiszMaksimum(d: { athlete_id: string; exercise_id: string; kg: number; powt: number | null }): Promise<Wynik> {
  const k = await kadra();
  if (!k || !poprawneId(d.athlete_id) || !poprawneId(d.exercise_id)) return BRAK;
  const kg = Math.round(Number(d.kg) * 100) / 100;
  const powt = d.powt === null ? null : Number(d.powt);
  if (!(kg > 0 && kg <= 1000)) return { blad: "Wpisz ciężar w kilogramach." };
  if (powt !== null && !(Number.isInteger(powt) && powt >= 1 && powt <= 12)) return { blad: "Do oszacowania maksimum podaj serię od 1 do 12 powtórzeń." };
  const max_kg = powt === null ? kg : szacujMaks(kg, powt);
  if (max_kg > 1000) return { blad: "Wpisz ciężar w kilogramach." };
  const { error } = await k.supabase
    .from("exercise_maxes")
    .upsert(
      { athlete_id: d.athlete_id, exercise_id: d.exercise_id, max_kg, from_load: powt === null ? null : kg, from_reps: powt, day: dzisiaj(), created_by: k.ja.id },
      { onConflict: "athlete_id,exercise_id,day" }
    );
  if (error) return { blad: opis(error, "Nie udało się zapisać maksimum.") };
  const ile = await odswiezSesje(k.supabase, { zawodnik: d.athlete_id });
  odswiez();
  return { ok: ile ? `Zapisano maksimum. Przeliczone przyszłe sesje: ${ile}.` : "Zapisano maksimum." };
}

export async function usunMaksimum(id: string): Promise<Wynik> {
  const k = await kadra();
  if (!k || !poprawneId(id)) return BRAK;
  const { data, error } = await k.supabase.from("exercise_maxes").delete().eq("id", id).select("athlete_id");
  if (error || !data?.length) return { blad: "Nie udało się usunąć maksimum." };
  await odswiezSesje(k.supabase, { zawodnik: data[0].athlete_id as string });
  odswiez();
  return { ok: "Usunięto maksimum." };
}
