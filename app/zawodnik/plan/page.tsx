import { Zaslepka } from "@/components/Zaslepka";

export const metadata = { title: "Plan" };

export default function PlanZawodnika() {
  return (
    <Zaslepka
      tytul="Plan"
      etap={3}
      opis="Twój plan tygodnia ze statusem treningów, synchronizacja z zegarkiem przez intervals.icu i kalendarz zawodów."
    />
  );
}
