import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { dodajDni } from "@/lib/daty";
import { klientIntervals } from "./client";
import { mapujAktywnosc, mapujWellness } from "./mapowanie";
import { zgody } from "./sync";

// Import historii z intervals.icu – wznawialny, w porcjach (jedno wywołanie ≈ 4 min).
// Kolejność dla każdego zawodnika: lista treningów i wellness miesiąc po miesiącu, potem moc co 1 s
// dla treningów z mocą. Stare treningi oznaczamy jako przeanalizowane, żeby zwykła synchronizacja
// nie liczyła dla nich realizacji planu. Import nie tworzy alertów ani powiadomień.

const DNI_PORCJI = 30;
const PACZKA_MOCY = 20;

export interface WynikImportu {
  zadania: number;
  dni: number;
  treningi: number;
  wellness: number;
  moc: number;
  zakonczone: number;
  zapytania: number;
  bledy: string[];
}

export async function importujHistorie(limitMs = 240_000): Promise<WynikImportu> {
  const start = Date.now();
  const jestCzas = () => Date.now() - start < limitMs;
  const admin = createAdminClient();
  const klient = klientIntervals();
  const wynik: WynikImportu = { zadania: 0, dni: 0, treningi: 0, wellness: 0, moc: 0, zakonczone: 0, zapytania: 0, bledy: [] };

  const { data: zadania } = await admin
    .from("intervals_backfill")
    .select("athlete_id, od, do_dnia, kursor")
    .is("zakonczono_at", null)
    .order("athlete_id");

  for (const zad of zadania ?? []) {
    if (!jestCzas()) break;
    wynik.zadania++;
    const id = zad.athlete_id as string;
    const doDnia = zad.do_dnia as string;
    let kursor = zad.kursor as string;
    try {
      const { data: profil } = await admin.from("athlete_profiles").select("intervals_athlete_id").eq("athlete_id", id).maybeSingle();
      const iid = profil?.intervals_athlete_id as string | null;
      if (!iid) {
        await admin.from("intervals_backfill").update({ blad: "Zawodnik nie jest powiązany z intervals.icu", updated_at: new Date().toISOString() }).eq("athlete_id", id);
        continue;
      }
      const z = await zgody(admin, id);
      if (!z.zdrowie) {
        await admin
          .from("intervals_backfill")
          .update({ blad: "Brak zgody zawodnika na przetwarzanie danych zdrowotnych – dane nie są pobierane.", updated_at: new Date().toISOString() })
          .eq("athlete_id", id);
        continue;
      }

      // 1. Lista treningów i wellness, porcjami po 30 dni
      while (kursor <= doDnia && jestCzas()) {
        const koniec = dodajDni(kursor, DNI_PORCJI - 1) < doDnia ? dodajDni(kursor, DNI_PORCJI - 1) : doDnia;
        const teraz = new Date().toISOString();
        const akt = (await klient.aktywnosci(iid, kursor, koniec)).map((a) => mapujAktywnosc(a, id)).filter((x) => x !== null);
        if (akt.length) {
          const { error } = await admin
            .from("activities")
            .upsert(akt.map((a) => ({ ...a, analyzed_at: teraz, synced_at: teraz })), { onConflict: "id", ignoreDuplicates: true });
          if (error) throw new Error(`zapis treningów: ${error.message}`);
        }
        const well = (await klient.wellness(iid, kursor, koniec)).map((w) => mapujWellness(w, id, z.cykl)).filter((x) => x !== null);
        if (well.length) {
          const { error } = await admin
            .from("wellness")
            .upsert(well.map((w) => ({ ...w, synced_at: teraz })), { onConflict: "athlete_id,day", ignoreDuplicates: true });
          if (error) throw new Error(`zapis wellness: ${error.message}`);
        }
        wynik.treningi += akt.length;
        wynik.wellness += well.length;
        wynik.dni += DNI_PORCJI;
        kursor = dodajDni(koniec, 1);
        await admin.from("intervals_backfill").update({ kursor, blad: null, updated_at: new Date().toISOString() }).eq("athlete_id", id);
      }
      if (kursor <= doDnia) break; // skończył się czas – dokończymy w następnym wywołaniu

      // 2. Moc co 1 s dla treningów z mocą
      let zostalo = true;
      while (jestCzas()) {
        const { data: brak, error } = await admin.rpc("treningi_bez_mocy", {
          p_athlete: id,
          p_od: zad.od as string,
          p_do: doDnia,
          p_limit: PACZKA_MOCY,
        });
        if (error) throw new Error(`lista treningów bez mocy: ${error.message}`);
        const ids = (brak ?? []) as string[];
        if (!ids.length) {
          zostalo = false;
          break;
        }
        for (const activityId of ids) {
          if (!jestCzas()) break;
          let watts: number[] = [];
          try {
            watts = await klient.mocCoSekunde(activityId);
          } catch (e) {
            // trening usunięty albo niedostępny – zapisujemy pustą tablicę, żeby go nie pobierać w kółko
            const status = (e as { status?: number }).status;
            if (status !== 404 && status !== 403) throw e;
          }
          const { error: blad } = await admin.from("activity_power").upsert({ activity_id: activityId, athlete_id: id, watts });
          if (blad) throw new Error(`zapis mocy: ${blad.message}`);
          wynik.moc++;
        }
      }
      if (!zostalo) {
        await admin
          .from("intervals_backfill")
          .update({ zakonczono_at: new Date().toISOString(), blad: null, updated_at: new Date().toISOString() })
          .eq("athlete_id", id);
        wynik.zakonczone++;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      wynik.bledy.push(msg);
      await admin.from("intervals_backfill").update({ blad: msg.slice(0, 300), updated_at: new Date().toISOString() }).eq("athlete_id", id);
    }
  }
  wynik.zapytania = klient.zapytania;
  return wynik;
}
