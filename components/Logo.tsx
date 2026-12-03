/* eslint-disable @next/next/no-img-element */
// Logo z ustawień firmy (może być w Supabase Storage albo w /public), dlatego zwykły <img>.
export function Logo({ url, nazwa, rozmiar = 44 }: { url: string; nazwa: string; rozmiar?: number }) {
  return (
    <img
      src={url || "/logo.png"}
      alt={nazwa}
      width={rozmiar}
      height={rozmiar}
      className="shrink-0 rounded-full object-contain"
      style={{ width: rozmiar, height: rozmiar }}
    />
  );
}
