import { requireOnboarded } from "@/lib/auth";
import { FormularzAkcji } from "@/components/FormularzAkcji";
import { zapiszMojProfil } from "@/app/trener/ustawienia/actions";

export const metadata = { title: "Moje konto" };

export default async function KontoMotorycznego() {
  const ja = await requireOnboarded("sc_coach");
  return (
    <section className="karta flex flex-col gap-3">
      <h1 className="naglowek text-2xl">Moje konto</h1>
      <p className="m-0 text-sm text-szary">{ja.email}</p>
      <FormularzAkcji akcja={zapiszMojProfil} przycisk="Zapisz">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Imię
            <input name="first_name" defaultValue={ja.first_name ?? ""} required className="pole" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Nazwisko
            <input name="last_name" defaultValue={ja.last_name ?? ""} required className="pole" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Telefon
            <input name="phone" type="tel" defaultValue={ja.phone ?? ""} className="pole" />
          </label>
        </div>
      </FormularzAkcji>
    </section>
  );
}
