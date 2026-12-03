import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Załącznik z czatu: dostęp sprawdza RLS wiadomości, plik otwiera link ważny 5 minut.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("messages").select("attachment_path, attachment_name").eq("id", Number(id)).maybeSingle();
  if (!data?.attachment_path) return new NextResponse("Nie znaleziono", { status: 404 });
  const { data: link } = await createAdminClient()
    .storage.from("czat")
    .createSignedUrl(data.attachment_path as string, 300, { download: (data.attachment_name as string) || true });
  if (!link) return new NextResponse("Nie znaleziono", { status: 404 });
  return NextResponse.redirect(link.signedUrl);
}
