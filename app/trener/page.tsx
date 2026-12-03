import Link from "next/link";
import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const DNI = ["NIEDZ.", "PON.", "WT.", "ŚR.", "CZW.", "PT.", "SOB."];

function numerTygodnia(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dzien = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dzien);
  const poczatek = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - poczatek.getTime()) / 86400000 + 1) / 7);
}

export default async function Pulpit() {
  const profil = await requireOnboarded("head_coach");
  const supabase = await createClient();

  const { data: zawodnicy } = await supabase
    .from("profiles")
    .select("id, onboarded_at, is_active")
    .eq("role", "athlete");
  type Z = { id: string; onboarded_at: string | null; is_active: boolean };
  const lista = (zawodnicy ?? []) as Z[];
  const aktywni = lista.filter((z) => z.is_active && z.onboarded_at).length;
  const zaproszeni = lista.filter((z) => z.is_active && !z.onboarded_at).length;

  const { count: kadra } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "sc_coach")
    .eq("is_active", true);

  const dzis = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Warsaw" }));
  const data = `${DNI[dzis.getDay()]} ${String(dzis.getDate()).padStart(2, "0")}.${String(dzis.getMonth() + 1).padStart(2, "0")} · TYDZIEŃ ${numerTygodnia(dzis)}`;

  const kpi = [
    { l: "AKTYWNI ZAWODNICY", v: String(aktywni), s: "po pierwszym logowaniu" },
    { l: "ZAPROSZENI", v: String(zaproszeni), s: "czekają na pierwsze logowanie" },
    { l: "TRENERZY MOTORYCZNI", v: String(kadra ?? 0), s: "aktywne konta" },
    { l: "SYGNAŁY", v: "—", s: "alerty pojawią się w Etapie 2" },
  ];

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-2">
        <header className="relative flex min-h-[240px] flex-col justify-between gap-6 overflow-hidden rounded-[28px] bg-glowny p-[30px] text-white">
          <svg viewBox="0 0 600 260" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
            <polyline points="0,230 220,205 330,140 520,170 600,120" fill="none" stroke="#17B7EC" strokeWidth="10" />
            <polyline points="0,170 240,190 350,100 500,120 600,70" fill="none" stroke="#17B7EC" strokeOpacity="0.5" strokeWidth="4" />
          </svg>
          <div className="relative flex flex-col gap-2">
            <span className="font-mono text-xs tracking-[0.08em] text-blekit-jasny">{data}</span>
            <h1 className="m-0 text-[38px] leading-[1.05] font-extrabold tracking-[-0.03em]">
              Dzień dobry{profil.first_name ? `, ${profil.first_name}` : ""}
            </h1>
            <span className="text-[15px] text-[#E3F4FC]">
              {zaproszeni > 0 ? `${zaproszeni} zaproszonych osób jeszcze się nie zalogowało` : "Wszyscy zaproszeni są już w aplikacji"}
            </span>
          </div>
          <div className="relative flex flex-wrap gap-2.5">
            <Link href="/trener/zawodnicy#zapros" className="rounded-full bg-white px-[22px] py-[13px] text-[15px] font-bold text-atrament no-underline hover:text-atrament">
              Zaproś zawodników
            </Link>
            <Link href="/trener/ustawienia" className="rounded-full border-[1.5px] border-[#7FD3F5] px-[22px] py-[13px] text-[15px] font-bold text-white no-underline hover:text-white">
              Ustawienia aplikacji
            </Link>
          </div>
        </header>

        <section aria-label="Podsumowanie" className="grid grid-cols-2 gap-4">
          {kpi.map((k) => (
            <div key={k.l} className="flex flex-col gap-1.5 rounded-3xl bg-white p-5 shadow-[0_8px_30px_rgba(10,42,66,0.06)]">
              <span className="etykieta">{k.l}</span>
              <span className="font-mono text-[32px] font-medium">{k.v}</span>
              <span className="text-xs text-szary">{k.s}</span>
            </div>
          ))}
        </section>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <section className="karta flex min-w-0 flex-[999_1_620px] flex-col gap-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="naglowek">Zespół</h2>
            <Link href="/trener/zawodnicy" className="text-sm font-semibold">
              Wszyscy ({lista.length})
            </Link>
          </div>
          <p className="m-0 text-sm text-szary">
            Tabela z TSS, CTL, TSB, realizacją planu i HRV pojawi się po podłączeniu intervals.icu (Etap 2).
          </p>
        </section>
        <aside className="karta flex max-w-[380px] flex-[1_1_300px] flex-col gap-2">
          <h2 className="naglowek">Sygnały</h2>
          <p className="m-0 text-sm text-szary">Tu trafią alerty: realizacja interwałów, HRV, sen, brak notatki tygodniowej, nowe pliki.</p>
        </aside>
      </div>
    </>
  );
}
