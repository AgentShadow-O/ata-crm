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
};

export const viewport: Viewport = {
  themeColor: "#132B29",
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
