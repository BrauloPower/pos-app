import { redirect } from "next/navigation";
import { requireOnboarded } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/lib/settings";
import { wymaganaNotatka } from "@/lib/plan/notatka";
import { dataPL, dodajDni, numerTygodnia } from "@/lib/daty";
import { Logo } from "@/components/Logo";
import { FormularzNotatki } from "./FormularzNotatki";

export const metadata = { title: "Notatka tygodniowa" };

export default async function Notatka() {
  const ja = await requireOnboarded("athlete");
  const tydzien = await wymaganaNotatka(await createClient(), ja.id, ja.onboarded_at);
  if (!tydzien) redirect("/zawodnik");
  const { company } = await getAppSettings();

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-[max(24px,env(safe-area-inset-top))] pb-12">
      <Logo url={company.logo_url} nazwa={company.name} />
      <div>
        <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Notatka tygodniowa</h1>
        <p className="m-0 text-sm text-szary">
          Tydzień {numerTygodnia(tydzien)} · {dataPL(tydzien)} – {dataPL(dodajDni(tydzien, 6))}. Wypełnij ją, aby dalej korzystać z aplikacji – trener
          zobaczy ją przy planowaniu kolejnego tygodnia.
        </p>
      </div>
      <FormularzNotatki tagi={company.weekly_note_tags ?? []} />
    </div>
  );
}
