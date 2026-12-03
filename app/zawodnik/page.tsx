import { requireOnboarded, inicjaly } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import { Logo } from "@/components/Logo";

export default async function StartZawodnika() {
  const ja = await requireOnboarded("athlete");
  const { company } = await getAppSettings();
  const dzis = new Date().toLocaleDateString("pl-PL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Warsaw",
  });

  return (
    <>
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-full bg-blekit font-extrabold text-glowny">
            {inicjaly(ja)}
          </span>
          <div className="flex flex-col">
            <span className="text-[13px] text-szary first-letter:uppercase">{dzis}</span>
            <h1 className="m-0 text-2xl font-extrabold tracking-[-0.03em]">Cześć{ja.first_name ? `, ${ja.first_name}` : ""}</h1>
          </div>
        </div>
        <Logo url={company.logo_url} nazwa={company.name} rozmiar={40} />
      </header>

      <section className="relative flex flex-col gap-3.5 overflow-hidden rounded-[28px] bg-glowny p-[22px] text-white">
        <svg viewBox="0 0 350 200" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
          <polyline points="0,180 130,165 190,115 280,135 350,95" fill="none" stroke="#17B7EC" strokeWidth="8" />
        </svg>
        <span className="relative self-start rounded-full bg-white px-[11px] py-[5px] text-xs font-bold text-glowny">
          Witaj w aplikacji
        </span>
        <span className="relative text-[22px] leading-tight font-extrabold tracking-[-0.03em]">
          Tu zobaczysz raport ostatniego treningu
        </span>
        <span className="relative text-sm text-[#E3F4FC]">
          Gdy trener połączy aplikację z intervals.icu, po każdym treningu pojawi się tu realizacja planu i najważniejsze liczby.
        </span>
      </section>

      <section className="flex flex-col gap-1.5 rounded-[22px] bg-white p-[18px] shadow-[0_6px_20px_rgba(10,42,66,0.06)]">
        <span className="text-[15px] font-bold">Jutro</span>
        <span className="text-sm text-szary">Plan treningowy pojawi się tutaj (Etap 3).</span>
      </section>
    </>
  );
}
