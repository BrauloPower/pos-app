import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { poprawneId } from "@/lib/silownia/cwiczenia";

// Film 3D ćwiczenia: dostęp sprawdza RLS (kadra, a zawodnik tylko ćwiczenia ze swojego programu), film otwiera link ważny godzinę.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const brak = () => new NextResponse("Nie znaleziono", { status: 404 });
  if (!poprawneId(id)) return brak();
  const { data } = await (await createClient()).from("exercises").select("animation_path").eq("id", id).maybeSingle();
  if (!data?.animation_path) return brak();
  const { data: link } = await createAdminClient().storage.from("cwiczenia").createSignedUrl(data.animation_path as string, 3600);
  if (!link) return brak();
  return NextResponse.redirect(link.signedUrl, { headers: { "Cache-Control": "private, no-store" } });
}
