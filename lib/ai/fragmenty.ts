/** Dzieli dokument na fragmenty ok. 1500 znaków, w miarę możliwości na granicach akapitów i zdań. */
export function podzielNaFragmenty(tekst: string, cel = 1500): string[] {
  const max = cel * 2;
  const akapity = tekst
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/([\p{Ll}])-\n([\p{Ll}])/gu, "$1$2") // wyrazy przeniesione w PDF
    .split(/\n\s*\n/)
    .map((a) => a.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean);
  const wynik: string[] = [];
  let bufor = "";
  const zamknij = () => {
    if (bufor.trim()) wynik.push(bufor.trim());
    bufor = "";
  };
  for (const a of akapity) {
    const czesci = a.length <= max ? [a] : a.split(/(?<=[.!?…])\s+|\n/).flatMap((z) => (z.length <= max ? [z] : (z.match(new RegExp(`[\\s\\S]{1,${cel}}`, "g")) ?? [])));
    for (const c of czesci) {
      if (bufor && bufor.length + c.length + 2 > cel) zamknij();
      bufor += (bufor ? (czesci.length > 1 ? " " : "\n\n") : "") + c;
    }
  }
  zamknij();
  return wynik;
}
