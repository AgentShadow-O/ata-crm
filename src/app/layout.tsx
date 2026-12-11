import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { CrmProvider } from "@/components/CrmProvider";

export const metadata: Metadata = {
  title: "ATA Consulting CRM",
  description: "Local SEO, AEO & GEO + AI Automation Agency CRM",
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
        className="min-h-screen bg-[#060813] text-[#F4F6FB]"
      >
        <CrmProvider>
          <AppShell>{children}</AppShell>
        </CrmProvider>
      </body>
    </html>
  );
}
