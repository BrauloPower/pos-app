import { createClient } from "@/lib/supabase/server";
import { PrzyciskPrzeczytane } from "./PrzyciskPrzeczytane";

/** Nieprzeczytane komunikaty trenera – na górze aplikacji zawodnika do czasu potwierdzenia. */
export async function NoweKomunikaty({ athleteId }: { athleteId: string }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("announcement_recipients")
    .select("announcement_id, announcements(title, body, created_at)")
    .eq("athlete_id", athleteId)
    .is("read_at", null)
    .limit(5);
  const lista = (data ?? []).filter((x) => x.announcements);
  if (!lista.length) return null;
  return (
    <div className="mb-3 flex flex-col gap-2">
      {lista.map((x) => {
        const a = x.announcements as unknown as { title: string; body: string; created_at: string };
        return (
          <section key={x.announcement_id as string} className="rounded-lg bg-atrament p-3 text-white shadow-[0_4px_14px_rgba(10,42,66,0.25)]">
            <span className="font-mono text-[11px] tracking-[0.08em] text-akcent uppercase">Komunikat od trenera</span>
            <h2 className="m-0 text-base font-extrabold">{a.title}</h2>
            <p className="m-0 mt-1 text-sm whitespace-pre-line text-[#DCEAF3]">{a.body}</p>
            <PrzyciskPrzeczytane id={x.announcement_id as string} />
          </section>
        );
      })}
    </div>
  );
}
