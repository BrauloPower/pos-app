import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Plik badania: dostęp sprawdza RLS (trener główny, zawodnik ze zgodą), plik otwiera link ważny 5 minut.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("athlete_files").select("storage_path, title").eq("id", id).maybeSingle();
  if (!data) return new NextResponse("Nie znaleziono", { status: 404 });
  const pobierz = new URL(req.url).searchParams.has("pobierz");
  const { data: link } = await createAdminClient()
    .storage.from("pliki")
    .createSignedUrl(data.storage_path as string, 300, pobierz ? { download: true } : undefined);
  if (!link) return new NextResponse("Nie znaleziono", { status: 404 });
  return NextResponse.redirect(link.signedUrl);
}
