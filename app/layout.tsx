import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, IBM_Plex_Mono } from "next/font/google";
import { RejestracjaSW } from "@/components/RejestracjaSW";
import { getAppSettings } from "@/lib/settings";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
});

export async function generateMetadata(): Promise<Metadata> {
  const ustawienia = await getAppSettings();
  const nazwa = ustawienia.company.short_name || ustawienia.company.name;
  return {
    title: { default: nazwa, template: `%s · ${nazwa}` },
    applicationName: nazwa,
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: nazwa, statusBarStyle: "default" },
    icons: {
      icon: [{ url: "/icons/icon-192.png", sizes: "192x192" }],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#EEF6FA",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl" className={`${jakarta.variable} ${plexMono.variable}`}>
      <body className="min-h-dvh antialiased">
        {children}
        <RejestracjaSW />
      </body>
    </html>
  );
}
