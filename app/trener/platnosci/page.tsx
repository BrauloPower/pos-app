import { Zaslepka } from "@/components/Zaslepka";

export const metadata = { title: "Płatności" };

export default function Platnosci() {
  return (
    <Zaslepka
      tytul="Płatności"
      etap={5}
      opis="Pakiety, subskrypcje grup i usługi jednorazowe przez Stripe, wpłaty ręczne (przelew, gotówka), zaległości i blokada po miesiącu, prośby o zmianę pakietu, oferty."
    />
  );
}
