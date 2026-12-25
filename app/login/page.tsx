import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import { Logo } from "@/components/Logo";
import { FormularzLogowania } from "./FormularzLogowania";
import { CzyscPlan } from "@/components/silownia/CzyscPlan";

export const metadata: Metadata = { title: "Logowanie" };

const BLEDY: Record<string, string> = {
  "link-nieaktywny": "Link wygasł lub został już użyty. Wyślij nowy link poniżej.",
  "konto-nieaktywne": "To konto zostało wyłączone. Skontaktuj się z trenerem.",
  "brak-zaproszenia": "Logowanie tylko dla osób zaproszonych przez trenera.",
};

export default async function Logowanie({
  searchParams,
}: {
  searchParams: Promise<{ blad?: string }>;
}) {
  const { blad } = await searchParams;
  const profil = await getCurrentProfile();
  if (profil && profil.is_active && !blad) redirect("/");

  const { company } = await getAppSettings();

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 pt-[max(40px,env(safe-area-inset-top))] pb-10">
      <CzyscPlan />
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <Logo url={company.logo_url} nazwa={company.name} rozmiar={88} />
          <h1 className="m-0 text-[28px] font-extrabold tracking-[-0.03em]">{company.short_name || company.name}</h1>
          {company.app_description ? <p className="m-0 text-sm text-szary">{company.app_description}</p> : null}
        </div>
        {blad && BLEDY[blad] ? (
          <p role="alert" className="mb-4 rounded-2xl bg-ostrzezenie-tlo px-4 py-3 text-sm font-semibold text-ostrzezenie">
            {BLEDY[blad]}
          </p>
        ) : null}
        <FormularzLogowania
          google={process.env.NEXT_PUBLIC_AUTH_GOOGLE === "true"}
          apple={process.env.NEXT_PUBLIC_AUTH_APPLE === "true"}
        />
        <p className="mt-6 text-center text-xs text-szary">
          Konto zakłada trener, wysyłając zaproszenie na Twój e-mail.
        </p>
      </div>
    </main>
  );
}
