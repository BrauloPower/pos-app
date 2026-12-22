import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { RejestracjaSW } from "@/components/RejestracjaSW";
import { getAppSettings } from "@/lib/settings";
import "./globals.css";

// iPhone i Mac używają systemowej SF Pro; Inter pobiera się tylko na pozostałych urządzeniach.
const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", preload: false });

export async function generateMetadata(): Promise<Metadata> {
  const ustawienia = await getAppSettings();
  const nazwa = ustawienia.company.short_name || ustawienia.company.name;
  return {
    title: { default: nazwa, template: `%s · ${nazwa}` },
    applicationName: nazwa,
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: nazwa, statusBarStyle: "black-translucent" },
    icons: {
      icon: [{ url: "/icons/icon-192.png", sizes: "192x192" }],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#071A2B",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl" className={inter.variable}>
      <body className="min-h-dvh antialiased">
        {children}
        <RejestracjaSW />
      </body>
    </html>
  );
}
