import { Zaslepka } from "@/components/Zaslepka";

export const metadata = { title: "Kalendarz" };

export default function Kalendarz() {
  return (
    <Zaslepka
      tytul="Kalendarz"
      etap={3}
      opis="Plan tygodnia zawodnika lub grupy, biblioteka treningów, kopiuj/wytnij/wklej, wysyłka do intervals.icu, notatka tygodniowa i kalendarz zawodów."
    />
  );
}
