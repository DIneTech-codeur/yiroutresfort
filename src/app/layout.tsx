import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
export const metadata: Metadata = {
  title: "Yirou Très Fort - Votre salle, votre énergie",
  description: "La force du collectif, le progrès de chacun. Gestion de salle de sport et espace personnel hors ligne, au Bénin.",
  manifest: "/manifest.webmanifest", icons: { icon: "/logo.svg", apple: "/icon-192.png" },
  appleWebApp: { capable: true, title: "Yirou Très Fort", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#17191e" };
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="fr"><body>{children}</body></html>;
}
