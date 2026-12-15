import type { Metadata, Viewport } from "next";
import { Instrument_Sans } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { CrmProvider } from "@/components/CrmProvider";

const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: "ATA Consulting CRM",
  description: "Local SEO, AEO & GEO + AI Automation Agency CRM",
  icons: { icon: "/logo.png", apple: "/logo.png" },
  // "Add to Home Screen" opens the CRM like an app, without the browser bars.
  appleWebApp: { capable: true, title: "ATA CRM", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#132B29",
  width: "device-width",
  initialScale: 1,
  // Lets the bottom bar sit above the iPhone home indicator (see env(safe-area-inset-*)).
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={sans.variable} suppressHydrationWarning>
      <body suppressHydrationWarning className="min-h-screen bg-canvas font-sans text-sm text-ink">
        <CrmProvider>
          <AppShell>{children}</AppShell>
        </CrmProvider>
      </body>
    </html>
  );
}
