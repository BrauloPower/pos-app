import type { Zdarzenie } from "@/lib/ai/typy";

/** Czyta odpowiedź serwera wiersz po wierszu. */
export async function* zdarzenia(r: Response): AsyncGenerator<Zdarzenie> {
  const czytnik = r.body!.pipeThrough(new TextDecoderStream()).getReader();
  let bufor = "";
  for (;;) {
    const { done, value } = await czytnik.read();
    bufor += value ?? "";
    const linie = bufor.split("\n");
    bufor = linie.pop() ?? "";
    for (const l of linie) if (l) yield JSON.parse(l) as Zdarzenie;
    if (done) return;
  }
}
