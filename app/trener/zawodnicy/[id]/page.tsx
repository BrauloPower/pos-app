import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOnboarded, imieNazwisko, inicjaly } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DYSCYPLINY, NAZWY_ROL } from "@/lib/moduly";
import { ZGODY, zgodyDlaRoli } from "@/lib/zgody";
import type { AktualnaZgoda, Profil, ProfilZawodnika } from "@/lib/types";
import { Komunikat } from "@/components/Komunikat";
import { ustawAktywnosc } from "../actions";
import { wczytajProgi, zapiszProgi } from "./progi-actions";
import { ProgiIStrefy } from "./ProgiIStrefy";

const NAZWA_DYSCYPLINY = Object.fromEntries(DYSCYPLINY.map((d) => [d.klucz, d.nazwa]));
const data = (s: string | null) => (s ? new Date(s).toLocaleDateString("pl-PL", { timeZone: "Europe/Warsaw" }) : "—");

async function Progi({ id }: { id: string }) {
  const w = await wczytajProgi(id);
  if (!w.sporty?.length) return <Komunikat rodzaj="blad">{w.blad ?? "Zawodnik nie ma ustawień sportów w intervals.icu."}</Komunikat>;
  return <ProgiIStrefy poczatek={w.sporty} ostrzezenie={w.ostrzezenie} zapisz={zapiszProgi.bind(null, id)} />;
}

export default async function Osoba({ params }: { params: Promise<{ id: string }> }) {
  await requireOnboarded("head_coach");
  const { id } = await params;
  const supabase = await createClient();

  const { data: p } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();
  const profil = p as Profil;

  const [{ data: az }, { data: zgody }] = await Promise.all([
    supabase.from("athlete_profiles").select("*").eq("athlete_id", id).maybeSingle(),
    supabase.from("current_consents").select("*").eq("user_id", id),
  ]);
  const zawodnik = az as ProfilZawodnika | null;
  const stanZgod = new Map(((zgody ?? []) as AktualnaZgoda[]).map((z) => [z.type, z]));

  const wiersze: [string, string][] = [
    ["E-mail", profil.email],
    ["Telefon", profil.phone || "—"],
    ["Rola", NAZWY_ROL[profil.role]],
    ["Pierwsze logowanie", data(profil.onboarded_at)],
  ];
  if (zawodnik) {
    wiersze.push(
      ["Dyscypliny", zawodnik.sports.map((s) => NAZWA_DYSCYPLINY[s] ?? s).join(", ") || "—"],
      ["Data urodzenia", data(zawodnik.birth_date)],
      ["Płeć", zawodnik.sex === "K" ? "Kobieta" : zawodnik.sex === "M" ? "Mężczyzna" : "—"],
      ["Miasto", zawodnik.city || "—"],
      ["intervals.icu", zawodnik.intervals_athlete_id || "niepołączone (Etap 2)"]
    );
  }

  return (
    <>
      <Link href="/trener/zawodnicy" className="text-sm font-semibold">
        ← Zawodnicy
      </Link>
      <section className="karta flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex size-14 items-center justify-center rounded-full bg-blekit text-lg font-extrabold text-glowny">
            {inicjaly(profil)}
          </span>
          <div className="flex flex-col">
            <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">{imieNazwisko(profil)}</h1>
            <span className="text-sm text-szary">{NAZWY_ROL[profil.role]}</span>
          </div>
        </div>
        <dl className="m-0 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[180px_1fr]">
          {wiersze.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="etykieta pt-0.5">{k}</dt>
              <dd className="m-0">{v}</dd>
            </div>
          ))}
        </dl>
        {zawodnik?.goals ? (
          <div className="flex flex-col gap-1">
            <span className="etykieta">Cele</span>
            <p className="m-0 text-sm whitespace-pre-line">{zawodnik.goals}</p>
          </div>
        ) : null}
      </section>

      {zawodnik && (
        <section id="progi" className="karta flex flex-col gap-3">
          <h2 className="naglowek">Progi i strefy</h2>
          <p className="m-0 text-sm text-szary">Zapisują się w intervals.icu. Z progów liczą się cele treningów w watach, min/km i uderzeniach serca.</p>
          <Suspense fallback={<p className="m-0 text-sm text-szary">Wczytuję z intervals.icu…</p>}>
            <Progi id={id} />
          </Suspense>
        </section>
      )}

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek">Zgody RODO</h2>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {zgodyDlaRoli(profil.role).map((t) => {
            const z = stanZgod.get(t);
            return (
              <li key={t} className="flex flex-wrap justify-between gap-2 rounded-2xl bg-tlo-pole px-4 py-3 text-sm">
                <span className="font-semibold">{ZGODY[t].tytul}</span>
                <span className={z?.granted ? "font-semibold text-ok" : "text-szary"}>
                  {z ? `${z.granted ? "udzielona" : "brak / wycofana"} · ${data(z.created_at)}` : "brak"}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="karta flex flex-col gap-3">
        <h2 className="naglowek">Dostęp do aplikacji</h2>
        <p className="m-0 text-sm text-szary">
          Wyłączone konto nie może się zalogować, a jego dane zostają w bazie. Konto można w każdej chwili włączyć ponownie.
        </p>
        <form action={ustawAktywnosc}>
          <input type="hidden" name="user_id" value={profil.id} />
          <input type="hidden" name="aktywny" value={profil.is_active ? "false" : "true"} />
          <button type="submit" className={profil.is_active ? "przycisk-jasny" : "przycisk"}>
            {profil.is_active ? "Wyłącz konto" : "Włącz konto"}
          </button>
        </form>
      </section>
    </>
  );
}
