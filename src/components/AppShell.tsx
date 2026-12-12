"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { WorkNudge } from "@/components/WorkNudge";
import { useCrm } from "@/components/CrmProvider";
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
  Timer,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Overview (My Day)", icon: Clock },
  { href: "/leads", label: "Cold Call & Sheet Sync", icon: ClipboardList },
  { href: "/pipeline", label: "Sales Pipeline", icon: Kanban },
  { href: "/onboarding", label: "Onboarding & 60-Day", icon: LayoutGrid },
  { href: "/work", label: "Daily Focus", icon: Timer },
  { href: "/calendar", label: "Google Calendar", icon: Calendar },
  { href: "/settings", label: "Services & Google Auth", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { googleAuth, clients, leads, refreshAll } = useCrm();
  const googleEmail = googleAuth.connected ? googleAuth.email : null;
  const [searchValue, setSearchValue] = useState("");
  const [showNotif, setShowNotif] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  // Close the alerts panel and pull fresh DB/auth state on every tab navigation.
  useEffect(() => {
    setShowNotif(false);
    refreshAll();
  }, [pathname, refreshAll]);

  useEffect(() => {
    if (!showNotif) return;
    const onDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotif(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowNotif(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showNotif]);

  // "/" focuses search; Alt+1…7 jumps between pages.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.("input, textarea, select");
      const n = e.altKey && e.code.startsWith("Digit") ? NAV_ITEMS[Number(e.code.slice(5)) - 1] : null;
      if (n) { e.preventDefault(); router.push(n.href); }
      else if (e.key === "/" && !typing) { e.preventDefault(); document.querySelector<HTMLInputElement>('[aria-label="Search leads"]')?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [router]);

  // Alerts are derived from live CRM data (previously hard-coded text).
  const alerts = useMemo(() => {
    const list: { id: string; label: string; text: string; tone: "accent" | "danger" }[] = [];
    clients
      .filter((c) => c.status === "UPSELL_READY")
      .forEach((c) =>
        list.push({
          id: `up-${c.id}`,
          label: "Day-60 Upsell:",
          text: `${c.companyName} is ready — pitch the AI Receptionist.`,
          tone: "accent",
        })
      );
    const callbacks = leads.filter((l) => l.statusLabel === "callback").length;
    if (callbacks > 0) {
      list.push({
        id: "callbacks",
        label: "Callbacks due:",
        text: `${callbacks} lead${callbacks === 1 ? "" : "s"} waiting for a follow-up call.`,
        tone: "danger",
      });
    }
    return list;
  }, [clients, leads]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchValue.trim();
    router.push(q ? `/leads?q=${encodeURIComponent(q)}` : "/leads");
  };

  return (
    <div className="min-h-screen flex bg-canvas text-ink relative">
      {/* Slim 68px Icon-Only Left Rail */}
      <aside className="w-[68px] shrink-0 bg-surface border-r border-line flex flex-col items-center justify-between py-5 sticky top-0 h-screen z-20">
        <div className="flex flex-col items-center gap-6">
          <Link
            href="/"
            className="w-10 h-10 rounded-full bg-accent flex items-center justify-center text-xs font-bold tracking-tight text-white"
            title="ATA Consulting CRM"
          >
            ATA
          </Link>

          <nav className="flex flex-col items-center gap-2.5" aria-label="Primary">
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
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "w-10 h-10 rounded-xl bg-accent text-white flex items-center justify-center transition"
                      : "w-10 h-10 rounded-xl text-muted hover:text-ink hover:bg-subtle flex items-center justify-center transition"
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
          aria-label={googleEmail ? `Connected: ${googleEmail}` : "Connect Google"}
          className="w-10 h-10 rounded-xl text-muted hover:text-accent hover:bg-subtle flex items-center justify-center transition"
        >
          <Sparkles className="w-4 h-4" />
        </Link>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <header className="px-6 py-4 flex items-center justify-between gap-4 max-w-[1440px] mx-auto w-full">
          <div className="flex items-center gap-4 flex-1 max-w-xl">
            <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-xs" role="search">
              <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search leads, clients (Enter)..."
                aria-label="Search leads"
                className="w-full bg-surface border border-line rounded-full pl-9 pr-4 py-2 text-xs text-ink focus:outline-none focus:border-accent"
              />
            </form>
            <span className="hidden sm:inline text-xs text-muted">
              ATA Consulting · Local SEO, AEO, GEO & AI
            </span>
          </div>

          <div className="flex items-center gap-2.5 relative" ref={notifRef}>
            <Link
              href="/settings"
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium border transition ${
                googleEmail
                  ? "bg-ok-soft border-ok/30 text-ok"
                  : "bg-accent-soft border-accent/30 text-accent hover:bg-subtle"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  googleEmail ? "bg-ok" : "bg-accent"
                }`}
              />
              {googleEmail ? `Google: ${googleEmail}` : "Connect Google"}
            </Link>

            <button
              type="button"
              onClick={() => setShowNotif((v) => !v)}
              aria-expanded={showNotif}
              aria-label="Notifications"
              className="w-9 h-9 rounded-full bg-surface border border-line flex items-center justify-center text-muted hover:text-ink transition relative"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {alerts.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-accent absolute top-1.5 right-2" />
              )}
            </button>

            {showNotif && (
              <div className="absolute right-0 top-12 w-72 bento-card p-4 space-y-2.5 z-50 text-xs">
                <div className="font-semibold text-ink">Today&apos;s Alerts</div>
                {alerts.length === 0 ? (
                  <div className="p-2.5 rounded-xl bg-subtle text-muted">
                    You&apos;re all caught up.
                  </div>
                ) : (
                  alerts.map((a) => (
                    <div
                      key={a.id}
                      className="p-2.5 rounded-xl bg-subtle border border-line text-ink"
                    >
                      <strong className={a.tone === "danger" ? "text-danger" : "text-accent"}>
                        {a.label}
                      </strong>{" "}
                      {a.text}
                    </div>
                  ))
                )}
              </div>
            )}

            <Link
              href="/settings"
              className="w-9 h-9 rounded-full bg-accent flex items-center justify-center text-xs font-semibold text-white"
              title="ATA Consulting"
              aria-label="Account settings"
            >
              AC
            </Link>
          </div>
        </header>

        <WorkNudge />
        <main className="px-6 pb-10 max-w-[1440px] mx-auto w-full flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
