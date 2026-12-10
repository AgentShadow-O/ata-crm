import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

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
    <html lang="en">
      <body className="min-h-screen bg-[#0B0B0D] text-[#F4F4F6]">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
