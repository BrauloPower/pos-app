import type { MetadataRoute } from "next";
import { getAppSettings } from "@/lib/settings";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const ustawienia = await getAppSettings();
  return {
    name: ustawienia.company.name,
    short_name: ustawienia.company.short_name || ustawienia.company.name,
    description: ustawienia.company.app_description || undefined,
    lang: "pl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#071A2B",
    theme_color: "#071A2B",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
