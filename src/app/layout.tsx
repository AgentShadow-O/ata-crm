import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { CrmProvider } from "@/components/CrmProvider";

export const metadata: Metadata = {
  title: "ATA Consulting CRM",
  description: "Local SEO, AEO & GEO + AI Automation Agency CRM",
};

export const viewport: Viewport = {
  themeColor: "#FAF7F2",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-canvas text-ink"
      >
        <CrmProvider>
          <AppShell>{children}</AppShell>
        </CrmProvider>
      </body>
    </html>
  );
}
