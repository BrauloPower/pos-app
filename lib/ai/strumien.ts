import "server-only";
import { opisBledu } from "./klient";
import type { Zdarzenie } from "./typy";
import type { Dostawca } from "./ustawienia";

/** Odpowiedź serwera wierszami JSON (typ Zdarzenie). Praca trwa do końca, także gdy ktoś zamknie okno. */
export function odpowiedzStrumieniem(dostawca: Dostawca, praca: (wyslij: (z: Zdarzenie) => void) => Promise<void>): Response {
  const koder = new TextEncoder();
  const strumien = new ReadableStream<Uint8Array>({
    async start(kontroler) {
      let otwarty = true;
      const wyslij = (z: Zdarzenie) => {
        if (!otwarty) return;
        try {
          kontroler.enqueue(koder.encode(`${JSON.stringify(z)}\n`));
        } catch {
          otwarty = false;
        }
      };
      try {
        await praca(wyslij);
        wyslij({ t: "koniec" });
      } catch (e) {
        wyslij({ t: "blad", v: opisBledu(e, dostawca) });
      } finally {
        if (otwarty) {
          try {
            kontroler.close();
          } catch {}
        }
      }
    },
  });
  return new Response(strumien, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
