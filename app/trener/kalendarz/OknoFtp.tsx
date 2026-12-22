import Link from "next/link";
import { use } from "react";
import type { ProgiSportow } from "@/lib/plan/progi";

export type Mftp = { waty: number; dzien: string } | null;

/** Aktualny próg FTP i FTP szacowane przez intervals.icu (mFTP) przy kalendarzu zawodnika. */
export function OknoFtp({ zawodnikId, progi, mftp: szacunek }: { zawodnikId: string; progi: Promise<ProgiSportow>; mftp: Promise<Mftp> }) {
  const ftp = use(progi).rower?.ftp ?? null;
  const mftp = use(szacunek);
  const roznica = ftp && mftp ? mftp.waty - ftp : null;
  const procent = roznica !== null && ftp ? Math.round((roznica / ftp) * 100) : 0;
  return (
    <section className="flex items-center gap-2.5 md:gap-4" aria-label="FTP zawodnika">
      <Wartosc nazwa="FTP" waty={ftp} />
      <div title={mftp ? `Szacowane przez intervals.icu, stan na ${mftp.dzien.split("-").reverse().join(".")}` : "intervals.icu nie ma jeszcze szacunku z ostatnich 4 tygodni"}>
        <Wartosc nazwa="mFTP" waty={mftp?.waty ?? null}>
          {roznica !== null && (
            <span className={`text-[12px] font-bold ${Math.abs(procent) >= 5 ? "text-ostrzezenie" : "text-szary"}`}>
              {roznica > 0 ? "+" : roznica < 0 ? "−" : "±"}
              {Math.abs(roznica)} W ({Math.abs(procent)}%)
            </span>
          )}
        </Wartosc>
      </div>
      <Link href={`/trener/zawodnicy/${zawodnikId}#progi`} className="text-[12px] font-bold" title="Progi i strefy zawodnika">
        Progi
      </Link>
    </section>
  );
}

function Wartosc({ nazwa, waty, children }: { nazwa: string; waty: number | null; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col leading-tight">
      <span className="text-[11px] font-semibold text-szary">{nazwa}</span>
      <span className="flex items-baseline gap-1.5 whitespace-nowrap">
        <b className="text-[15px]">{waty ? `${waty} W` : "brak"}</b>
        {children}
      </span>
    </div>
  );
}
