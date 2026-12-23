import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // wszystko poza plikami statycznymi, ikonami, manifestem i service workerem
    "/((?!_next/static|_next/image|favicon.ico|icons/|logo.png|sw.js|manifest.webmanifest|offline.html|wzor-treningu-silowego.xlsx).*)",
  ],
};
