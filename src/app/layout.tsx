import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter/opsz.css";
import "@fontsource-variable/inter/opsz-italic.css";
import { Formes } from "@/components/formes";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "aTickets", template: "%s · aTickets" },
  description: "Scan et suivi des tickets de caisse",
  appleWebApp: { capable: true, title: "aTickets", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#F5F5F3",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full" suppressHydrationWarning>
        {children}
        <Formes />
      </body>
    </html>
  );
}
