import type { Profil } from "@/lib/types";

export function imieNazwisko(p: Pick<Profil, "first_name" | "last_name" | "email">): string {
  const pelne = [p.first_name, p.last_name].filter(Boolean).join(" ");
  return pelne || p.email;
}

export function inicjaly(p: Pick<Profil, "first_name" | "last_name" | "email">): string {
  const i = `${p.first_name?.[0] ?? ""}${p.last_name?.[0] ?? ""}`;
  return (i || p.email.slice(0, 2)).toUpperCase();
}
