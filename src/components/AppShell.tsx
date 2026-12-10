"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Clock,
  ClipboardList,
  Kanban,
  LayoutGrid,
  Calendar,
  Settings,
  Search,
  Bell,
  Sparkles,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Overview (My Day)", icon: Clock },
  { href: "/leads", label: "Cold Call & Sheet Sync", icon: ClipboardList },
  { href: "/pipeline", label: "Sales Pipeline", icon: Kanban },
  { href: "/onboarding", label: "Onboarding & 60-Day", icon: LayoutGrid },
  { href: "/calendar", label: "Google Calendar", icon: Calendar },
  { href: "/settings", label: "Services & Google Auth", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [searchValue, setSearchValue] = useState("");
  const [showNotif, setShowNotif] = useState(false);

  useEffect(() => {
    fetch("/api/auth/status")
      .then((r) => r.json())
      .then((d) => {
        if (d.connected && d.email) setGoogleEmail(d.email);
      })
      .catch(() => {});
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchValue.trim();
    router.push(q ? `/leads?q=${encodeURIComponent(q)}` : "/leads");
  };

  return (
    <div className="min-h-screen flex bg-[#060813] text-[#F4F6FB] relative">
      {/* Cosmic Starfield & Space Blue Nebula Background */}
      <div className="starfield-bg" aria-hidden="true" />

      {/* Slim 68px Icon-Only Left Rail */}
      <aside className="w-[68px] shrink-0 bg-[#090D1C]/95 backdrop-blur border-r border-[#3B6EFF]/15 flex flex-col items-center justify-between py-5 sticky top-0 h-screen z-20">
        <div className="flex flex-col items-center gap-6">
          <Link
            href="/"
            className="w-10 h-10 rounded-full bg-gradient-to-br from-[#3B6EFF] to-[#162447] border border-[#60A5FA]/50 flex items-center justify-center text-xs font-bold tracking-tight text-white shadow-[0_0_20px_rgba(59,110,255,0.4)]"
            title="ATA Consulting CRM"
          >
            ATA
          </Link>

          <nav className="flex flex-col items-center gap-2.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={
                    active
                      ? "w-10 h-10 rounded-xl bg-white text-[#0B1021] flex items-center justify-center shadow-[0_0_16px_rgba(255,255,255,0.25)] transition"
                      : "w-10 h-10 rounded-xl text-[#7C88A6] hover:text-white hover:bg-[#141D36] flex items-center justify-center transition"
                  }
                >
                  <Icon className="w-4 h-4" />
                </Link>
              );
            })}
          </nav>
        </div>

        <Link
          href="/settings"
          title={googleEmail ? `Connected: ${googleEmail}` : "Connect Google"}
          className="w-10 h-10 rounded-xl text-[#7C88A6] hover:text-[#60A5FA] hover:bg-[#141D36] flex items-center justify-center transition"
        >
          <Sparkles className="w-4 h-4" />
        </Link>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <header className="px-6 py-4 flex items-center justify-between gap-4 max-w-[1440px] mx-auto w-full">
          <div className="flex items-center gap-4 flex-1 max-w-xl">
            <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-[#7C88A6] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search leads, clients (Enter)..."
                className="w-full bg-[#0E1426]/90 border border-[#3B6EFF]/20 rounded-full pl-9 pr-4 py-2 text-xs text-white placeholder-[#7C88A6] focus:outline-none focus:border-[#3B6EFF]"
              />
            </form>
            <span className="hidden sm:inline text-xs text-[#8E9BB8]">
              ATA Consulting · Local SEO, AEO, GEO & AI
            </span>
          </div>

          <div className="flex items-center gap-2.5 relative">
            <Link
              href="/settings"
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium border transition ${
                googleEmail
                  ? "bg-[#193524]/70 border-[#4ADE80]/30 text-[#6EE7A0]"
                  : "bg-[#162447]/80 border-[#3B6EFF]/35 text-[#60A5FA] hover:bg-[#1D305E]"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  googleEmail ? "bg-[#4ADE80]" : "bg-[#60A5FA]"
                }`}
              />
              {googleEmail ? `Google: ${googleEmail}` : "Connect Google"}
            </Link>

            <button
              type="button"
              onClick={() => setShowNotif((v) => !v)}
              className="w-9 h-9 rounded-full bg-[#0E1426] border border-[#3B6EFF]/20 flex items-center justify-center text-[#A1AEC9] hover:text-white transition relative"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              <span className="w-2 h-2 rounded-full bg-[#3B6EFF] absolute top-1.5 right-2" />
            </button>

            {showNotif && (
              <div className="absolute right-0 top-12 w-72 bento-card p-4 space-y-2.5 z-50 text-xs">
                <div className="font-semibold text-white">Today&apos;s Alerts</div>
                <div className="p-2.5 rounded-xl bg-[#090D1C] border border-[#3B6EFF]/20 text-[#D4DCF0]">
                  <strong className="text-[#60A5FA]">Day-60 Upsell:</strong> Kool It Services hit #2 Maps — pitch AI Receptionist.
                </div>
                <div className="p-2.5 rounded-xl bg-[#090D1C] border border-[#3B6EFF]/20 text-[#D4DCF0]">
                  <strong className="text-[#F08A6C]">10:30 AM Call:</strong> Manchester HAVC Ltd (Discovery).
                </div>
              </div>
            )}

            <Link
              href="/settings"
              className="w-9 h-9 rounded-full bg-[#3B6EFF] flex items-center justify-center text-xs font-semibold text-white shadow-[0_0_16px_rgba(59,110,255,0.45)]"
              title="ATA Consulting"
            >
              AC
            </Link>
          </div>
        </header>

        <main className="px-6 pb-10 max-w-[1440px] mx-auto w-full flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
