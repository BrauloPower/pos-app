"use client";

import { useEffect, useRef, useState } from "react";
import { adresFilmu, pelnaNazwa, zOdnosnikami, type Cwiczenie } from "@/lib/silownia/cwiczenia";

/** Film 3D odtwarzany w pętli, bez dźwięku. Bez pobierania, bo tak zwykle wymaga licencja. */
export function Film3D({ cwiczenie }: { cwiczenie: Pick<Cwiczenie, "id" | "name" | "name_pl" | "animation_path" | "animation_credit"> }) {
  const [blad, setBlad] = useState(false);
  const film = useRef<HTMLVideoElement>(null);
  const adres = adresFilmu(cwiczenie);
  useEffect(() => {
    // kto ogranicza animacje w systemie, sam włącza film
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) film.current?.play().catch(() => {});
  }, [adres]);
  if (!adres) return null;
  if (blad) return <p className="m-0 rounded-md bg-tlo p-6 text-center text-sm text-szary">Nie udało się wczytać filmu. Otwórz ćwiczenie jeszcze raz.</p>;
  const odtwarzacz = (
    <video
      ref={film}
      src={adres}
      className="block aspect-video w-full rounded-md bg-black object-contain"
      loop
      muted
      playsInline
      controls
      controlsList="nodownload noremoteplayback"
      disablePictureInPicture
      preload="metadata"
      onContextMenu={(e) => e.preventDefault()}
      onError={() => setBlad(true)}
      aria-label={`Film 3D: ${pelnaNazwa(cwiczenie)}`}
    />
  );
  if (!cwiczenie.animation_credit) return odtwarzacz;
  return (
    <figure className="m-0">
      {odtwarzacz}
      <figcaption className="mt-1 text-[11px] leading-snug text-szary">
        {zOdnosnikami(cwiczenie.animation_credit).map((x, i) =>
          x.href ? (
            <a key={i} href={x.href} target="_blank" rel="noopener noreferrer" className="text-szary underline">
              {x.tekst}
            </a>
          ) : (
            x.tekst
          )
        )}
      </figcaption>
    </figure>
  );
}

/** Karta ćwiczenia: film z lewej, obok pracujące mięśnie, technika i typowe błędy. */
export function KartaCwiczenia({
  cwiczenie: c,
  latwiejsze,
  trudniejsze,
  otworz,
  przyciski,
  bezNaglowka = false,
}: {
  cwiczenie: Cwiczenie;
  latwiejsze?: Cwiczenie;
  trudniejsze?: Cwiczenie;
  otworz: (id: string) => void;
  przyciski?: React.ReactNode;
  /** gdy nazwę pokazuje już tytuł okna */
  bezNaglowka?: boolean;
}) {
  const glowne = c.primary_muscles ?? [];
  const pomocnicze = c.secondary_muscles ?? [];
  const opisane = glowne.length || pomocnicze.length || c.technique || c.mistakes;
  return (
    <article className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {!bezNaglowka && <h2 className="m-0 text-xl font-bold tracking-[-0.02em]">{c.name}</h2>}
          {!bezNaglowka && c.name_pl && <p className="m-0 text-szary">({c.name_pl})</p>}
          <p className="m-0 mt-1 text-[13px] text-szary">{[c.muscle_group, c.equipment].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex gap-2">{przyciski}</div>
      </header>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:gap-6">
        <div className="flex flex-col gap-2">
          {c.animation_path ? <Film3D cwiczenie={c} /> : <p className="m-0 flex aspect-video items-center justify-center rounded-md bg-tlo text-sm text-szary">Brak filmu 3D</p>}
          {c.video_url && (
            <a href={c.video_url} target="_blank" rel="noopener noreferrer" className="self-start text-sm font-semibold">
              ▶ Film na YouTube
            </a>
          )}
          {(latwiejsze || trudniejsze) && (
            <dl className="m-0 mt-1 grid gap-1 text-sm">
              {(
                [
                  ["Za ciężko?", latwiejsze],
                  ["Za lekko?", trudniejsze],
                ] as const
              ).map(
                ([pytanie, w]) =>
                  w && (
                    <div key={pytanie} className="flex flex-wrap gap-x-2">
                      <dt className="text-szary">{pytanie}</dt>
                      <dd className="m-0">
                        <button type="button" className="text-left font-semibold text-glowny" onClick={() => otworz(w.id)}>
                          {pelnaNazwa(w)}
                        </button>
                      </dd>
                    </div>
                  )
              )}
            </dl>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Miesnie tytul="Mięśnie główne" lista={glowne} styl="bg-[#ff5a4f]/25 text-[#ffb4ad]" />
          <Miesnie tytul="Mięśnie pomocnicze" lista={pomocnicze} styl="bg-tlo text-atrament" />
          <Opis tytul="Technika" tekst={c.technique} />
          <Opis tytul="Typowe błędy" tekst={c.mistakes} />
          {!opisane && <p className="m-0 text-sm text-szary">To ćwiczenie nie ma jeszcze opisu.</p>}
        </div>
      </div>
    </article>
  );
}

function Miesnie({ tytul, lista, styl }: { tytul: string; lista: string[]; styl: string }) {
  if (!lista.length) return null;
  return (
    <section>
      <h3 className="m-0 mb-1.5 text-sm font-bold">{tytul}</h3>
      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
        {lista.map((m) => (
          <li key={m} className={`znaczek ${styl}`}>
            {m}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Opis({ tytul, tekst }: { tytul: string; tekst: string | null }) {
  if (!tekst) return null;
  return (
    <section>
      <h3 className="m-0 mb-1 text-sm font-bold">{tytul}</h3>
      <p className="m-0 text-sm leading-relaxed whitespace-pre-line">{tekst}</p>
    </section>
  );
}
