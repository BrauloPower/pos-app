import Link from "next/link";
import { redirect } from "next/navigation";
import { Komunikat } from "@/components/Komunikat";
import { imieNazwisko, requireOnboarded } from "@/lib/auth";
import { dzisiaj } from "@/lib/daty";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { POLA_CWICZENIA, poprawneId, type Cwiczenie } from "@/lib/silownia/cwiczenia";
import type { PozycjaRozgrzewki, Rozgrzewka } from "@/lib/silownia/programy";
import { wczytajMaksima, wczytajProgram, wczytajSkroty } from "@/lib/silownia/programy-serwer";
import { trenerzyMotoryczni, uwagiBezOdpowiedzi } from "@/lib/silownia/ocena-serwer";
import { wczytajWyniki } from "@/lib/silownia/wyniki-serwer";
import type { Profil } from "@/lib/types";
import { BibliotekaCwiczen } from "./BibliotekaCwiczen";
import { EdytorProgramu } from "./EdytorProgramu";
import { ListaProgramow } from "./ListaProgramow";
import { Maksima, type Osoba } from "./Maksima";
import type { Grupa } from "./Przypisz";
import { Rozgrzewki } from "./Rozgrzewki";
import { UwagiBezOdpowiedzi } from "./UwagiZawodnikow";

const WIDOKI = [
  ["programy", "Programy"],
  ["cwiczenia", "Ćwiczenia"],
  ["rozgrzewki", "Rozgrzewki"],
  ["maksima", "Maksima"],
] as const;
export type ParametrySilowni = Promise<{ widok?: string; p?: string; z?: string }>;

/** Wspólny ekran „Siłownia” trenera głównego i motorycznego. Co widać i co można zmienić, decyduje RLS. */
export async function StronaSilowni({ rola, parametry }: { rola: "head_coach" | "sc_coach"; parametry: ParametrySilowni }) {
  const [ja, q] = await Promise.all([requireOnboarded(rola), parametry]);
  const [ustawienia, supabase] = await Promise.all([getAppSettings(), createClient()]);
  const baza = rola === "head_coach" ? "/trener" : "/motoryczny";
  if (!modulWidoczny(ustawienia, "trening_silowy", "trener")) redirect(baza);
  const widok = WIDOKI.find(([k]) => k === q.widok)?.[0] ?? "programy";
  const dzis = dzisiaj();

  const osoby = async (): Promise<Osoba[]> => {
    const { data } = await supabase.from("profiles").select("id, first_name, last_name, email").eq("role", "athlete").eq("is_active", true).order("last_name");
    return ((data ?? []) as Pick<Profil, "id" | "first_name" | "last_name" | "email">[]).map((x) => ({ id: x.id, nazwa: imieNazwisko(x) }));
  };
  const cwiczenia = async () => {
    const { data, error } = await supabase.from("exercises").select(POLA_CWICZENIA).order("name");
    return { lista: (data ?? []) as unknown as Cwiczenie[], blad: !!error };
  };
  const rozgrzewki = async (): Promise<Rozgrzewka[]> => {
    const [{ data }, { data: uzycia }] = await Promise.all([
      supabase.from("warmup_templates").select("id, name, created_by, warmup_items(position, exercise_id, quantity, tempo, note)").order("name"),
      supabase.from("program_sessions").select("warmup_template_id").not("warmup_template_id", "is", null).is("archived_at", null),
    ]);
    return (data ?? []).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      moja: rola === "head_coach" || r.created_by === ja.id,
      uzycia: (uzycia ?? []).filter((u) => u.warmup_template_id === r.id).length,
      pozycje: ((r.warmup_items ?? []) as unknown as (PozycjaRozgrzewki & { position: number })[]).sort((a, b) => a.position - b.position),
    }));
  };

  let tresc: React.ReactNode;
  let listaUwag: React.ReactNode = null;
  if (q.p && poprawneId(q.p)) {
    const program = await wczytajProgram(supabase, q.p);
    if (!program) {
      tresc = <Komunikat rodzaj="blad">Nie znaleziono tego programu. Mógł zostać usunięty albo nie masz do niego dostępu.</Komunikat>;
    } else {
      const [zawodnicy, cw, roz, maksima, { data: grupy }, { data: trwajace }, wyniki] = await Promise.all([
        osoby(),
        cwiczenia(),
        rozgrzewki(),
        wczytajMaksima(supabase, program.athlete_id ? [program.athlete_id] : []),
        program.athlete_id ? { data: [] } : supabase.from("chat_groups").select("id, name").order("name"),
        supabase.from("programs").select("id, athlete_id, name, start_date, cycle_weeks").eq("status", "aktywny").eq("is_template", false),
        program.athlete_id && program.id ? wczytajWyniki(supabase, program.id, program.athlete_id) : null,
      ]);
      // Grupy widoczne dla trenera; ze składu pokazujemy tylko zawodników, do których ma dostęp
      const idGrup = (grupy ?? []).map((g) => g.id as string);
      const { data: sklad } = idGrup.length ? await createAdminClient().from("chat_group_members").select("group_id, user_id").in("group_id", idGrup) : { data: [] };
      const moje: Grupa[] = (grupy ?? [])
        .map((g) => ({ id: g.id as string, nazwa: g.name as string, czlonkowie: (sklad ?? []).filter((s) => s.group_id === g.id && zawodnicy.some((z) => z.id === s.user_id)).map((s) => s.user_id as string) }))
        .filter((g) => g.czlonkowie.length);
      tresc = (
        <EdytorProgramu
          key={program.id}
          baza={baza}
          program={program}
          zawodnik={zawodnicy.find((z) => z.id === program.athlete_id) ?? null}
          zawodnicy={zawodnicy}
          grupy={moje}
          trwajace={(trwajace ?? []) as never}
          cwiczenia={cw.lista}
          rozgrzewki={roz}
          maksima={maksima}
          wyniki={wyniki}
          dzis={dzis}
        />
      );
    }
  } else if (widok === "cwiczenia") {
    const cw = await cwiczenia();
    tresc = cw.blad ? <Komunikat rodzaj="blad">Nie udało się wczytać ćwiczeń. Odśwież stronę.</Komunikat> : <BibliotekaCwiczen cwiczenia={cw.lista} mozeUsuwac={rola === "head_coach"} />;
  } else if (widok === "rozgrzewki") {
    const [cw, roz] = await Promise.all([cwiczenia(), rozgrzewki()]);
    tresc = <Rozgrzewki rozgrzewki={roz} cwiczenia={cw.lista} />;
  } else if (widok === "maksima") {
    const [zawodnicy, cw] = await Promise.all([osoby(), cwiczenia()]);
    tresc = <Maksima zawodnicy={zawodnicy} maksima={await wczytajMaksima(supabase, zawodnicy.map((z) => z.id))} cwiczenia={cw.lista} wybrany={q.z} />;
  } else {
    // trener główny odpowiada tam, gdzie zawodnik nie ma trenera motorycznego; ten ma swoją listę na ekranie startowym
    const uwagi = async () => (rola === "head_coach" ? uwagiBezOdpowiedzi(supabase, await trenerzyMotoryczni()) : []);
    const [zawodnicy, programy, bezOdpowiedzi] = await Promise.all([osoby(), wczytajSkroty(supabase), uwagi()]);
    if (bezOdpowiedzi.length)
      listaUwag = (
        <section id="uwagi" className="karta flex scroll-mt-20 flex-col gap-3">
          <h2 className="naglowek">Uwagi bez odpowiedzi</h2>
          <UwagiBezOdpowiedzi uwagi={bezOdpowiedzi} baza={baza} />
        </section>
      );
    tresc = programy.blad ? <Komunikat rodzaj="blad">Nie udało się wczytać programów. Odśwież stronę.</Komunikat> : <ListaProgramow baza={baza} programy={programy.lista} zawodnicy={zawodnicy} wybrany={zawodnicy.find((z) => z.id === q.z)?.id ?? ""} dzis={dzis} />;
  }

  return (
    <>
      {!q.p && (
        <nav className="flex flex-wrap gap-1 self-start rounded-full bg-okno p-1 shadow-karta" aria-label="Siłownia">
          {WIDOKI.map(([k, nazwa]) => (
            <Link key={k} href={`${baza}/silownia?widok=${k}`} aria-current={k === widok ? "page" : undefined} className={`flex min-h-9 items-center rounded-full px-4 text-sm font-semibold no-underline ${k === widok ? "bg-wybrany text-white" : "text-szary"}`}>
              {nazwa}
            </Link>
          ))}
        </nav>
      )}
      {listaUwag}
      {tresc}
    </>
  );
}
