import { Fragment } from "react";

// Prosty podgląd tekstu agenta: akapity, listy, nagłówki i **pogrubienie**. Bez HTML z zewnątrz.

const wLinii = (t: string) => t.split(/(\*\*[^*\n]+\*\*)/g).map((c, i) => (c.startsWith("**") && c.endsWith("**") && c.length > 4 ? <b key={i}>{c.slice(2, -2)}</b> : <Fragment key={i}>{c}</Fragment>));

export function TekstAI({ tekst }: { tekst: string }) {
  const bloki: { typ: "p" | "h" | "ul" | "ol"; w: string[] }[] = [];
  for (const linia of tekst.split("\n")) {
    const l = linia.trim();
    const pkt = l.match(/^[-•*]\s+(.*)$/);
    const nr = l.match(/^\d{1,2}[.)]\s+(.*)$/);
    const h = l.match(/^#{1,4}\s+(.*)$/);
    const typ = !l ? null : h ? "h" : pkt ? "ul" : nr ? "ol" : "p";
    if (!typ) {
      // pusty wiersz kończy akapit, ale nie listę
      if (bloki.at(-1)?.typ === "p") bloki.push({ typ: "p", w: [] });
      continue;
    }
    const tresc = (h ?? pkt ?? nr)?.[1] ?? l;
    const ost = bloki.at(-1);
    if (ost && ost.typ === typ && typ !== "h") ost.w.push(tresc);
    else bloki.push({ typ, w: [tresc] });
  }
  return (
    <div className="flex flex-col gap-2 [overflow-wrap:anywhere]">
      {bloki
        .filter((b) => b.w.length)
        .map((b, i) => {
          if (b.typ === "h") return <b key={i} className="text-[14px]">{wLinii(b.w[0])}</b>;
          if (b.typ === "p") return <p key={i} className="m-0">{b.w.map((x, j) => <Fragment key={j}>{j > 0 && <br />}{wLinii(x)}</Fragment>)}</p>;
          const Lista = b.typ;
          return (
            <Lista key={i} className={`m-0 flex flex-col gap-1 pl-4 ${b.typ === "ul" ? "list-disc" : "list-decimal"}`}>
              {b.w.map((x, j) => <li key={j}>{wLinii(x)}</li>)}
            </Lista>
          );
        })}
    </div>
  );
}
