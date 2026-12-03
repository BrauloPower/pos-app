"use client";

import { useRouter } from "next/navigation";

export function WyborTreningu({
  opcje,
  wybrany,
  bazowyHref,
}: {
  opcje: { id: string; etykieta: string }[];
  wybrany: string | null;
  bazowyHref: string; // np. /trener/raport/<id>?tryb=trening&a=
}) {
  const router = useRouter();
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold text-szary">
      Trening
      <select
        className="pole py-2 text-sm"
        value={wybrany ?? ""}
        onChange={(e) => router.push(bazowyHref + encodeURIComponent(e.target.value))}
      >
        {opcje.map((o) => (
          <option key={o.id} value={o.id}>
            {o.etykieta}
          </option>
        ))}
      </select>
    </label>
  );
}
