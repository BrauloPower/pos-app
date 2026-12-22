import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import { Logo } from "@/components/Logo";
import { FormularzOnboardingu } from "./FormularzOnboardingu";

export const metadata: Metadata = { title: "Pierwsze uruchomienie" };

export default async function Onboarding() {
  const profil = await requireRole("head_coach", "sc_coach", "athlete");
  if (profil.onboarded_at) redirect("/");
  const { company } = await getAppSettings();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-5 pt-[max(32px,env(safe-area-inset-top))] pb-8">
      <header className="flex items-center gap-3">
        <Logo url={company.logo_url} nazwa={company.name} rozmiar={48} />
        <div>
          <p className="etykieta m-0">Pierwsze uruchomienie</p>
          <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Uzupełnij profil</h1>
        </div>
      </header>
      <FormularzOnboardingu
        rola={profil.role}
        email={profil.email}
        regulaminUrl={company.terms_url}
        prywatnoscUrl={company.privacy_url}
      />
    </main>
  );
}
