"use client";

import { useState } from "react";

export function WyborOdbiorcow({ grupy, zawodnicy }: { grupy: { id: string; nazwa: string }[]; zawodnicy: { id: string; nazwa: string }[] }) {
  const [doKogo, setDoKogo] = useState("wszyscy");
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex flex-col gap-0.5">
        <span className="etykieta">Do kogo</span>
        <select name="do" className="pole w-auto" value={doKogo} onChange={(e) => setDoKogo(e.target.value)}>
          <option value="wszyscy">Wszyscy zawodnicy</option>
          {grupy.map((g) => (
            <option key={g.id} value={`g:${g.id}`}>
              Grupa: {g.nazwa}
            </option>
          ))}
          <option value="wybrani">Wybrani zawodnicy…</option>
        </select>
      </label>
      {doKogo === "wybrani" && (
        <div className="grid grid-cols-1 gap-x-4 gap-y-1 rounded-md border border-ramka p-2 sm:grid-cols-3">
          {zawodnicy.map((z) => (
            <label key={z.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="zawodnik" value={z.id} className="size-4" />
              {z.nazwa}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
