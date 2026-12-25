import Link from "next/link";
import { dodajDni, poniedzialek } from "@/lib/daty";
import { adresTreningu } from "@/lib/silownia/trening";

/** Wejście do treningu z programu siłowego. Przyszłe treningi z tego tygodnia można zrobić wcześniej. */
export function PrzyciskTreningu({ sesja, tydzien, status, dzien, dzis }: { sesja: string; tydzien: number; status?: string; dzien: string; dzis: string }) {
  if (!status && dzien > dodajDni(poniedzialek(dzis), 6)) return null;
  const [napis, klasa] =
    status === "zakonczony"
      ? ["Zobacz wyniki", "przycisk-jasny"]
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
