import { redirect } from "next/navigation";
import { getCurrentProfile, STRONA_STARTOWA } from "@/lib/auth";

export default async function Start() {
  const profil = await getCurrentProfile();
  if (!profil) redirect("/login");
  if (!profil.onboarded_at) redirect("/onboarding");
  redirect(STRONA_STARTOWA[profil.role]);
}
