import { RozmowaAsystenta } from "@/components/ai/RozmowaAsystenta";
import { PytanieOZgode } from "@/components/ai/PytanieOZgode";
import { requireOnboarded } from "@/lib/auth";
import type { WiadomoscAI } from "@/lib/ai/typy";
import { ustawieniaAI } from "@/lib/ai/ustawienia";
import { getAppSettings, modulWidoczny } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Asystent" };

export default async function StronaAsystenta({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ja = await requireOnboarded("athlete");
  const [{ q }, ustawienia, supabase] = await Promise.all([searchParams, getAppSettings(), createClient()]);
  const nazwa = `Asystent ${ustawienia.company.short_name || ustawienia.company.name}`;
  const dziala = ustawieniaAI(ustawienia.company.ai).polaczony && modulWidoczny(ustawienia, "asystent", "zawodnik");
  const [{ data: zgoda }, { data: ostatnia }] = await Promise.all([
    supabase.rpc("ma_zgode_ai", { p_user: ja.id }),
    supabase.from("asystent_wiadomosci").select("session_id").eq("athlete_id", ja.id).order("id", { ascending: false }).limit(1),
  ]);
  const sesja = (ostatnia?.[0]?.session_id as string | undefined) ?? null;
  const { data } = sesja && dziala && zgoda === true
    ? await supabase.from("asystent_wiadomosci").select("id, role, content, extra").eq("athlete_id", ja.id).eq("session_id", sesja).order("id", { ascending: false }).limit(40)
    : { data: [] };

  return (
    <>
      <h1 className="naglowek text-2xl">{nazwa}</h1>
      {!dziala ? (
        <section className="karta text-sm text-szary">Asystent jest teraz wyłączony. Z pytaniami pisz do trenera na czacie.</section>
      ) : zgoda !== true ? (
        <PytanieOZgode />
      ) : (
        <RozmowaAsystenta sesjaPoczatkowa={sesja} poczatkowe={((data ?? []) as WiadomoscAI[]).reverse()} szkic={typeof q === "string" ? q.slice(0, 300) : ""} />
      )}
    </>
  );
}
