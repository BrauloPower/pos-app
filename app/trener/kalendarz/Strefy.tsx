import { czasGodz, liczbaPL } from "@/lib/format-sport";
import { dataPL } from "@/lib/daty";
import { REGULY } from "@/lib/plan/analiza";
import { KOLORY_STREF, NAZWY_STREF } from "@/lib/plan/kroki";
import type { OkresTreningu, Porownanie } from "@/lib/plan/porownanie";
import { DNI_6_TYG } from "@/lib/plan/porownanie";
import { procentyStref, type SumaStref } from "@/lib/plan/strefy-czas";

const hmm = (s: number) => (s >= 30 ? czasGodz(s).replace(" h", "") : "0:00");
const znak = (x: number, dec = 0) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${liczbaPL(Math.abs(x), dec)}`;

/** Skąd pochodzi czas w strefach – do podpowiedzi. */
function opisZrodla(s: SumaStref): string {
  const calosc = s.sekundy.reduce((a, b) => a + b, 0);
  return [
    s.zTetna === 0 ? "z mocy" : s.zTetna >= calosc ? "z tętna" : `z mocy, a ${hmm(s.zTetna)} h z tętna (treningi bez mocy)`,
    "bez siłowni",
    s.bezDanych ? `bez danych o strefach: ${s.bezDanych} (np. ze Stravy)` : "",
  ]
    .filter(Boolean)
    .join("; ");
}

/** Czas w strefach 1–7 w podsumowaniu tygodnia: godziny i procent. */
export function StrefyTygodnia({ strefy, plan }: { strefy: SumaStref; plan: number[] | null }) {
  const sekundy = plan ?? strefy.sekundy;
  const p = procentyStref(sekundy);
  const maks = Math.max(...p);
  if (!maks) return strefy.bezDanych ? <span className="col-span-full text-[11px] text-szary">Brak danych o strefach</span> : null;
  return (
    <div className="col-span-full flex flex-col" title={plan ? "Zaplanowany czas w strefach" : `Czas w strefach ${opisZrodla(strefy)}`}>
      <span className="flex justify-between text-[11px] text-szary">
        <span>Strefy{plan ? " (plan)" : ""}</span>
        {!plan && strefy.bezDanych > 0 && <span className="text-ostrzezenie">bez {strefy.bezDanych} tren.</span>}
      </span>
      {sekundy.map((s, i) => (
        <span key={i} className={`grid grid-cols-[16px_1fr_34px_32px] items-center gap-1 text-[12px] leading-[16.5px] ${s ? "" : "opacity-45"}`}>
          <span className="text-szary">Z{i + 1}</span>
          <span className="h-2 rounded-xs" style={{ width: `${Math.max(s ? 3 : 0, (p[i] / maks) * 100)}%`, background: KOLORY_STREF[i] }} />
          <span className="text-right text-atrament">{hmm(s)}</span>
          <b className="text-right text-atrament">{liczbaPL(p[i])}%</b>
        </span>
      ))}
    </div>
  );
}

const stanFormy = (tsb: number) =>
  tsb < REGULY.tsbNisko ? { kolor: "#FF7A7A", nazwa: "duże zmęczenie" } : tsb > REGULY.tsbSwiezo ? { kolor: "#5CC8FF", nazwa: "świeży" } : { kolor: "#4ADE94", nazwa: "w normie" };

/** TSB na niedzielę danego tygodnia: CTL minus ATL. */
export function Tsb({ dzien, ctl, atl, prognoza, duzy = false }: { dzien: string; ctl: number | null; atl: number | null; prognoza: boolean; duzy?: boolean }) {
  if (ctl === null || atl === null) return null;
  const tsb = Math.round(ctl) - Math.round(atl);
  const { kolor, nazwa } = stanFormy(tsb);
  const opis = `TSB na niedzielę ${dataPL(dzien)}: CTL ${liczbaPL(ctl)} − ATL ${liczbaPL(atl)}, ${nazwa}${prognoza ? ". Prognoza z zaplanowanego TSS" : ""}`;
  if (duzy) {
    return (
      <div className="flex flex-col leading-tight" title={opis}>
        <span className="text-[11px] font-semibold text-szary">
          TSB nd {dataPL(dzien, { day: "numeric", month: "numeric" })}
          {prognoza ? " (prog.)" : ""}
        </span>
        <span className="flex items-baseline gap-1.5 whitespace-nowrap">
          <b className="text-[17px]" style={{ color: kolor }}>
            {znak(tsb)}
          </b>
          <span className="text-[12px] text-szary">
            CTL {liczbaPL(ctl)} · ATL {liczbaPL(atl)}
          </span>
        </span>
      </div>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-black/35 px-2 whitespace-nowrap" title={opis}>
      TSB nd{prognoza ? " (prog.)" : ""} <b style={{ color: kolor }}>{znak(tsb)}</b> · CTL {liczbaPL(ctl)} · ATL {liczbaPL(atl)}
    </span>
  );
}

/** Okno: ostatnie 6 tygodni na tle 3 miesięcy, średnio na tydzień. */
export function PanelPorownania({ p, nazwa, zamknij }: { p: Porownanie; nazwa: string; zamknij: () => void }) {
  const [a, b] = [p.szesc, p.trzy];
  const [pa, pb] = [procentyStref(a.strefy.sekundy), procentyStref(b.strefy.sekundy)];
  const maks = Math.max(1, ...pa, ...pb);
  const maStrefy = pb.some((x) => x > 0);
  const naTydzien = (o: OkresTreningu, x: number) => x / o.tygodnie;
  const wiersze: [string, string, string, number | null][] = [
    ["TSS", liczbaPL(naTydzien(a, a.tss)), liczbaPL(naTydzien(b, b.tss)), b.tss ? naTydzien(a, a.tss) / naTydzien(b, b.tss) - 1 : null],
    ["Czas", `${hmm(naTydzien(a, a.czas))} h`, `${hmm(naTydzien(b, b.czas))} h`, b.czas ? naTydzien(a, a.czas) / naTydzien(b, b.czas) - 1 : null],
    ["Treningi", liczbaPL(naTydzien(a, a.treningi), 1), liczbaPL(naTydzien(b, b.treningi), 1), b.treningi ? naTydzien(a, a.treningi) / naTydzien(b, b.treningi) - 1 : null],
  ];
  return (
    <aside className="karta flex w-full shrink-0 flex-col gap-3 overflow-y-auto p-3 lg:h-(--kal) lg:w-[360px]" aria-label={`6 tygodni i 3 miesiące: ${nazwa}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col">
          <h2 className="m-0 text-base font-bold">6 tygodni na tle 3 miesięcy</h2>
          <span className="text-[12px] text-szary">{nazwa} · średnio na tydzień</span>
        </div>
        <button type="button" className="px-1 text-lg leading-none text-szary" onClick={zamknij} aria-label="Zamknij porównanie">
          ×
        </button>
      </div>

      <WykresCtl forma={p.forma} />

      <table className="w-full border-collapse text-right font-mono text-[13px]">
        <thead>
          <tr className="text-[12px] text-szary">
            <th className="py-1 text-left font-medium">Na tydzień</th>
            <th className="font-medium">6 tyg.</th>
            <th className="font-medium">3 mies.</th>
            <th className="font-medium">zmiana</th>
          </tr>
        </thead>
        <tbody>
          {wiersze.map(([n, x, y, zm]) => (
            <tr key={n} className="border-t border-linia">
              <td className="py-1 text-left text-szary">{n}</td>
              <td className="font-bold">{x}</td>
              <td className="text-szary">{y}</td>
              <td>{zm === null ? "—" : `${znak(zm * 100)}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {maStrefy ? (
        <table className="w-full border-collapse text-right font-mono text-[13px]">
          <caption className="pb-1 text-left font-sans text-[13px] font-bold">Czas w strefach</caption>
          <thead>
            <tr className="text-[12px] text-szary">
              <th className="w-6 py-1 text-left font-medium">
                <span className="sr-only">Strefa</span>
              </th>
              <th className="font-medium">
                <span className="sr-only">Wykres</span>
              </th>
              <th className="font-medium" colSpan={2}>
                6 tyg.
              </th>
              <th className="font-medium" colSpan={2}>
                3 mies.
              </th>
            </tr>
          </thead>
          <tbody>
            {KOLORY_STREF.map((kolor, i) => {
              const roznica = Math.round(pa[i]) - Math.round(pb[i]);
              return (
                <tr key={kolor} className="border-t border-linia" title={`Strefa ${i + 1} (${NAZWY_STREF[i]}): ${znak(roznica)} pkt proc. względem 3 miesięcy`}>
                  <td className="py-1.5 text-left font-bold">Z{i + 1}</td>
                  <td className="w-[92px] pr-1">
                    <span className="flex flex-col gap-0.5">
                      <span className="h-2 rounded-xs" style={{ width: `${(pa[i] / maks) * 100}%`, background: kolor }} />
                      <span className="h-1 rounded-xs bg-szary" style={{ width: `${(pb[i] / maks) * 100}%` }} />
                    </span>
                  </td>
                  <td>{hmm(naTydzien(a, a.strefy.sekundy[i]))}</td>
                  <td className="w-9 font-bold">{liczbaPL(pa[i])}%</td>
                  <td className="text-szary">{hmm(naTydzien(b, b.strefy.sekundy[i]))}</td>
                  <td className="w-9 text-szary">{liczbaPL(pb[i])}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="m-0 text-[13px] text-szary">Brak danych o strefach z ostatnich 3 miesięcy.</p>
      )}
      {maStrefy && <span className="text-[12px] text-szary">Kolorowy pasek: 6 tygodni, szary: 3 miesiące.</span>}
      <p className="m-0 mt-auto text-[12px] text-szary">
        Strefy liczone {opisZrodla(b.strefy)}.{p.odDnia ? ` Dane zawodnika są dopiero od ${dataPL(p.odDnia, { day: "numeric", month: "long" })}, więc 3 miesiące obejmują ${liczbaPL(b.tygodnie, 0)} tyg.` : ""}
      </p>
    </aside>
  );
}

/** CTL z 3 miesięcy; zaznaczone ostatnie 6 tygodni. */
function WykresCtl({ forma }: { forma: Porownanie["forma"] }) {
  if (forma.length < 2) return null;
  const [w, h] = [334, 84];
  const min = Math.min(...forma.map((f) => f.ctl)) - 2;
  const max = Math.max(...forma.map((f) => f.ctl)) + 2;
  const x = (i: number) => (i / (forma.length - 1)) * w;
  const y = (v: number) => h - ((v - min) / (max - min)) * h;
  const i6 = Math.max(0, forma.length - DNI_6_TYG);
  const [start, sr, koniec] = [forma[0], forma[i6], forma.at(-1)!];
  return (
    <figure className="m-0 flex flex-col gap-1">
      <figcaption className="flex justify-between text-[13px]">
        <b>CTL</b>
        <span className="text-szary">
          {liczbaPL(start.ctl)} → {liczbaPL(sr.ctl)} → <b className="text-atrament">{liczbaPL(koniec.ctl)}</b>
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full rounded-md bg-tlo" role="img" aria-label={`CTL: ${liczbaPL(start.ctl)} na początku, ${liczbaPL(sr.ctl)} przed 6 tygodniami, ${liczbaPL(koniec.ctl)} teraz`}>
        <rect x={x(i6)} y={0} width={w - x(i6)} height={h} fill="#17B7EC" opacity={0.16} />
        <polyline points={forma.map((f, i) => `${x(i)},${y(f.ctl)}`).join(" ")} fill="none" stroke="#5CC8FF" strokeWidth={2} strokeLinejoin="round" />
        {forma.map((f, i) => (
          <rect key={f.day} x={x(i) - w / forma.length / 2} y={0} width={w / forma.length} height={h} fill="transparent">
            <title>{`${dataPL(f.day)}: CTL ${liczbaPL(f.ctl)}${f.atl !== null ? `, ATL ${liczbaPL(f.atl)}, TSB ${znak(Math.round(f.ctl) - Math.round(f.atl))}` : ""}`}</title>
          </rect>
        ))}
      </svg>
      <span className="flex justify-between text-[12px] text-szary">
        <span>{dataPL(start.day)}</span>
        <span>ostatnie 6 tygodni zaznaczone</span>
        <span>{dataPL(koniec.day)}</span>
      </span>
    </figure>
  );
}
