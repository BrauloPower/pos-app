import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import { Logo } from "@/components/Logo";
import { FormularzHasla } from "./FormularzHasla";

export const metadata: Metadata = { title: "Ustaw logowanie" };

export default async function UstawHaslo({
  searchParams,
}: {
  searchParams: Promise<{ powitanie?: string }>;
}) {
  const profil = await getCurrentProfile();
  if (!profil) redirect("/login?blad=link-nieaktywny");
  const { powitanie } = await searchParams;
  const { company } = await getAppSettings();
  const dalej = profil.onboarded_at ? "/" : "/onboarding";

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <Logo url={company.logo_url} nazwa={company.name} rozmiar={72} />
          <h1 className="m-0 text-[26px] font-extrabold tracking-[-0.03em]">
            {powitanie ? `Witaj w ${company.short_name || company.name}` : "Ustaw nowe hasło"}
          </h1>
          <p className="m-0 text-sm text-szary">
            {powitanie
              ? "Wybierz, jak chcesz się logować. Możesz ustawić hasło albo logować się jednorazowym linkiem wysyłanym na e-mail."
              : "Wpisz nowe hasło do swojego konta."}
          </p>
        </div>
        <div className="karta flex flex-col gap-4">
          <FormularzHasla dalej={dalej} />
          {powitanie ? (
            <Link href={dalej} className="przycisk-jasny w-full">
              Wolę logować się linkiem z e-maila
            </Link>
          ) : null}
        </div>
        <p className="mt-4 text-center text-xs text-szary">Trener nie zna i nie może poznać Twojego hasła.</p>
      </div>
    </main>
  );
}
