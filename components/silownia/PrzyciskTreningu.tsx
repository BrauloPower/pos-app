import Link from "next/link";
import { dodajDni, poniedzialek } from "@/lib/daty";
import { adresTreningu } from "@/lib/silownia/trening";

/** Wejście do treningu z programu siłowego. Przyszłe treningi z tego tygodnia można zrobić wcześniej. */
export function PrzyciskTreningu({ sesja, tydzien, status, dzien, dzis, czeka }: { sesja: string; tydzien: number; status?: string; dzien: string; dzis: string; czeka?: "ocena" | "odpowiedz" }) {
  if (!status && dzien > dodajDni(poniedzialek(dzis), 6)) return null;
  const [napis, klasa] =
    status === "zakonczony"
      ? czeka === "odpowiedz"
        ? ["Trener odpowiedział", "przycisk-akcent"]
        : [czeka === "ocena" ? "Oceń trening" : "Zobacz wyniki", "przycisk-jasny"]
      : status === "w_trakcie"
        ? ["Kontynuuj trening", "przycisk-akcent min-h-12"]
        : dzien === dzis
          ? ["Rozpocznij trening", "przycisk-akcent min-h-12"]
          : dzien < dzis
            ? ["Uzupełnij trening", "przycisk-jasny"]
            : ["Zrób wcześniej", "przycisk-jasny"];
  return (
    <Link href={adresTreningu(sesja, tydzien)} className={klasa}>
      {napis}
    </Link>
  );
}
