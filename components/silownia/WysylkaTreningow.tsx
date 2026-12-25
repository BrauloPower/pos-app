"use client";

import { useEffect } from "react";
import { wyslijWpisy, zapamietanyPlan, zapomnijPlan } from "./schowekTreningu";

/** Na każdym ekranie zawodnika: dosyła serie, które czekały w telefonie na sieć. */
export function WysylkaTreningow({ zawodnik }: { zawodnik: string }) {
  useEffect(() => {
    const plan = zapamietanyPlan();
    // plan poprzedniej osoby na tym telefonie albo treningu sprzed kilku dni
    if (plan && (plan.zawodnik !== zawodnik || Date.now() - Date.parse(plan.wczytano) > 3 * 86_400_000)) zapomnijPlan();
    let czas: ReturnType<typeof setTimeout>;
    let koniec = false;
    const probuj = async () => {
      clearTimeout(czas);
      const ok = await wyslijWpisy(zawodnik);
      if (!ok && !koniec) czas = setTimeout(probuj, 20000);
    };
    const widoczna = () => document.visibilityState === "visible" && probuj();
    probuj();
    window.addEventListener("online", probuj);
    document.addEventListener("visibilitychange", widoczna);
    window.addEventListener("pos-trening", probuj);
    return () => {
      koniec = true;
      clearTimeout(czas);
      window.removeEventListener("online", probuj);
      document.removeEventListener("visibilitychange", widoczna);
      window.removeEventListener("pos-trening", probuj);
    };
  }, [zawodnik]);
  return null;
}
