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
          <section key={x.announcement_id as string} className="hero p-4">
            <span className="text-[13px] font-semibold text-glowny">Komunikat od trenera</span>
            <h2 className="m-0 text-base font-extrabold">{a.title}</h2>
            <p className="m-0 mt-1 text-sm whitespace-pre-line text-blekit-jasny">{a.body}</p>
            <PrzyciskPrzeczytane id={x.announcement_id as string} />
          </section>
        );
      })}
    </div>
  );
}
