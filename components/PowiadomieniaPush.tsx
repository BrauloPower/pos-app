"use client";

import { useEffect, useState, useTransition } from "react";
import { Komunikat } from "@/components/Komunikat";
import { kluczPubliczny, powiadomienieProbne, usunSubskrypcje, zapiszPreferencje, zapiszSubskrypcje } from "@/app/powiadomienia/actions";

type Prefs = { chat: boolean; komunikaty: boolean; plan: boolean; alerty: boolean };

const ETYKIETY: { klucz: keyof Prefs; nazwa: string; role: string[] }[] = [
  { klucz: "chat", nazwa: "Nowe wiadomości w czacie", role: ["head_coach", "sc_coach", "athlete"] },
  { klucz: "komunikaty", nazwa: "Komunikaty od trenera", role: ["athlete"] },
  { klucz: "plan", nazwa: "Nowy lub zmieniony plan", role: ["athlete"] },
  { klucz: "alerty", nazwa: "Alerty (zawody, notatki, odchylenia)", role: ["head_coach", "sc_coach"] },
];

function zB64(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

export function PowiadomieniaPush({ rola, prefs }: { rola: string; prefs: Prefs }) {
  const [wsparcie, setWsparcie] = useState<"tak" | "nie" | "ios" | null>(null);
  const [subskrypcja, setSubskrypcja] = useState<PushSubscription | null>(null);
  const [p, setP] = useState(prefs);
  const [stan, setStan] = useState<{ ok?: string; blad?: string }>({});
  const [trwa, start] = useTransition();

  useEffect(() => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const zainstalowana = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setWsparcie(ios && !zainstalowana ? "ios" : "nie");
      return;
    }
    setWsparcie("tak");
    navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then(setSubskrypcja).catch(() => {});
  }, []);

  const wlacz = () =>
    start(async () => {
      try {
        const zgoda = await Notification.requestPermission();
        if (zgoda !== "granted") return setStan({ blad: "Przeglądarka nie zezwoliła na powiadomienia. Zmień to w ustawieniach strony." });
        const klucz = await kluczPubliczny();
        if (!klucz) return setStan({ blad: "Powiadomienia są chwilowo niedostępne." });
        const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
        await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: zB64(klucz) as BufferSource });
        const w = await zapiszSubskrypcje(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }, navigator.userAgent);
        setStan(w);
        if (w.ok) setSubskrypcja(sub);
      } catch {
        setStan({ blad: "Nie udało się włączyć powiadomień na tym urządzeniu." });
      }
    });

  const wylacz = () =>
    start(async () => {
      if (!subskrypcja) return;
      const endpoint = subskrypcja.endpoint;
      await subskrypcja.unsubscribe().catch(() => {});
      setStan(await usunSubskrypcje(endpoint));
      setSubskrypcja(null);
    });

  const zmienPref = (k: keyof Prefs, v: boolean) => {
    const n = { ...p, [k]: v };
    setP(n);
    start(async () => setStan(await zapiszPreferencje(n)));
  };

  return (
    <section className="karta flex flex-col gap-2.5">
      <h2 className="naglowek">Powiadomienia</h2>
      {wsparcie === "ios" && (
        <p className="m-0 text-sm text-szary">
          Na iPhonie powiadomienia działają po dodaniu aplikacji do ekranu początkowego: w Safari stuknij <b>Udostępnij</b> →{" "}
          <b>Do ekranu początkowego</b>, otwórz aplikację z ikony i wróć tutaj.
        </p>
      )}
      {wsparcie === "nie" && <p className="m-0 text-sm text-szary">Ta przeglądarka nie obsługuje powiadomień.</p>}
      {wsparcie === "tak" && (
        <div className="flex flex-wrap items-center gap-2">
          {subskrypcja ? (
            <>
              <span className="znaczek bg-[#E4F4EA] text-ok">włączone na tym urządzeniu</span>
              <button type="button" className="przycisk-jasny" disabled={trwa} onClick={() => start(async () => setStan(await powiadomienieProbne()))}>
                Wyślij próbne
              </button>
              <button type="button" className="text-xs font-bold text-szary" disabled={trwa} onClick={wylacz}>
                wyłącz
              </button>
            </>
          ) : (
            <button type="button" className="przycisk" disabled={trwa} onClick={wlacz}>
              Włącz powiadomienia na tym urządzeniu
            </button>
          )}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        {ETYKIETY.filter((e) => e.role.includes(rola)).map((e) => (
          <label key={e.klucz} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={p[e.klucz]} onChange={(ev) => zmienPref(e.klucz, ev.target.checked)} className="size-4 accent-[#0A5A8F]" />
            {e.nazwa}
          </label>
        ))}
      </div>
      {stan.ok && <Komunikat rodzaj="ok">{stan.ok}</Komunikat>}
      {stan.blad && <Komunikat rodzaj="blad">{stan.blad}</Komunikat>}
    </section>
  );
}
