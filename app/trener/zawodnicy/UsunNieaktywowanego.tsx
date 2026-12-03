"use client";

import { usunNieaktywowanego } from "./actions";

/** Przycisk usuwający nieaktywowane konto (z potwierdzeniem). Działa też wewnątrz innego formularza. */
export function UsunNieaktywowanego({ id, email, wFormularzu = false }: { id: string; email: string; wFormularzu?: boolean }) {
  const przycisk = (
    <button
      type="submit"
      formAction={wFormularzu ? usunNieaktywowanego : undefined}
      name="user_id"
      value={id}
      className="text-sm font-semibold text-ostrzezenie"
      onClick={(e) => {
        if (!confirm(`Usunąć konto ${email}? Osoba jeszcze go nie aktywowała – potem możesz ją zaprosić od nowa.`)) e.preventDefault();
      }}
    >
      Usuń
    </button>
  );
  return wFormularzu ? przycisk : <form action={usunNieaktywowanego}>{przycisk}</form>;
}
