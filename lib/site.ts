import "server-only";
import { headers } from "next/headers";

/** Adres aplikacji do linków w e-mailach (z NEXT_PUBLIC_SITE_URL, zapasowo z nagłówków). */
export async function adresAplikacji(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Tylko ścieżki wewnętrzne – ochrona przed przekierowaniem na obcą stronę. */
export function bezpiecznaSciezka(next: string | null | undefined, zapas = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return zapas;
  return next;
}
