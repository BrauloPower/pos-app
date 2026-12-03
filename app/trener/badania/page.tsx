import { Zaslepka } from "@/components/Zaslepka";

export const metadata = { title: "Badania" };

export default function Badania() {
  return (
    <Zaslepka
      tytul="Badania i pliki"
      etap={4}
      opis="Wyniki badań z trendem na tle normy, testy wydolnościowe, dokumenty i pliki treningowe od zawodników."
    />
  );
}
