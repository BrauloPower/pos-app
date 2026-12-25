import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLICZNE = ["/login", "/auth", "/offline.html", "/trening-offline", "/api/cron", "/api/intervals/webhook", "/api/stripe/webhook"];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  // Nie wstawiać kodu między createServerClient a getClaims – odświeża sesję.
  // getClaims sprawdza podpis tokenu na miejscu, bez pytania serwera logowania przy każdym kliknięciu.
  const { data: sesja } = await supabase.auth.getClaims();

  const sciezka = request.nextUrl.pathname;
  const publiczna = PUBLICZNE.some((p) => sciezka === p || sciezka.startsWith(p + "/"));

  if (!sesja?.claims && !publiczna) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}
