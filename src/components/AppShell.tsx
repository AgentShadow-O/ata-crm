"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Calendar, Kanban, LayoutDashboard, MoreHorizontal, Phone, Search, Settings, Timer, Users } from "lucide-react";
import { WorkNudge } from "@/components/WorkNudge";
import { useCrm } from "@/components/CrmProvider";
import { isCallbackDue } from "@/lib/leads";

// Order matters: Alt+1…7 jumps to these.
const NAV_ITEMS = [
  { href: "/", label: "Today", icon: LayoutDashboard },
  { href: "/leads", label: "Leads", icon: Phone },
  { href: "/pipeline", label: "Pipeline", icon: Kanban },
  { href: "/onboarding", label: "Clients", icon: Users },
  { href: "/work", label: "Focus", icon: Timer },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/settings", label: "Settings", icon: Settings },
];

// The phone bar has room for five tabs plus "More", so the least-used pages go behind it.
const PRIMARY_TABS = NAV_ITEMS.slice(0, 5);
const MORE_ITEMS = NAV_ITEMS.slice(5);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { googleAuth, clients, leads, refreshAll } = useCrm();
  const googleEmail = googleAuth.connected ? googleAuth.email : null;
  const [searchValue, setSearchValue] = useState("");
  const [showNotif, setShowNotif] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  // Close the alerts panel and pull fresh DB/auth state on every tab navigation.
  useEffect(() => {
    setShowNotif(false);
    setShowMore(false);
    refreshAll();
  }, [pathname, refreshAll]);

  useEffect(() => {
    if (!showMore) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setShowMore(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showMore]);

  useEffect(() => {
    if (!showNotif) return;
    const onDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setShowNotif(false);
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

  const alerts = useMemo(() => {
    const list: { id: string; title: string; text: string; href: string }[] = clients
      .filter((c) => c.status === "UPSELL_READY")
      .map((c) => ({ id: `up-${c.id}`, title: c.companyName, text: "Day 60 reached. Pitch the AI Receptionist.", href: "/onboarding" }));
    const due = leads.filter((l) => isCallbackDue(l)).length;
    if (due > 0) list.unshift({ id: "callbacks", title: `${due} callback${due === 1 ? "" : "s"} due`, text: "Open the call queue.", href: "/leads?view=due" });
    return list;
  }, [clients, leads]);

  const dueCount = useMemo(() => leads.filter((l) => isCallbackDue(l)).length, [leads]);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const moreActive = MORE_ITEMS.some((i) => isActive(i.href));

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchValue.trim();
    router.push(q ? `/leads?q=${encodeURIComponent(q)}` : "/leads");
  };

  return (
    <div className="flex min-h-[100dvh] bg-canvas text-ink">
      <aside className="sticky top-0 z-20 hidden h-screen w-14 shrink-0 flex-col bg-sidebar px-2 py-4 md:flex lg:w-56 lg:px-3">
        <Link href="/" className="mb-6 flex items-center gap-2.5 px-1" aria-label="ATA Consulting CRM">
          {/* The logo is navy on white, so it sits on a white tile against the dark sidebar. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-md bg-white object-contain" />
          <span className="hidden text-sm font-semibold text-white lg:block">ATA Consulting</span>
        </Link>

        <nav className="flex flex-1 flex-col gap-0.5" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className={`flex h-9 items-center justify-center gap-3 rounded-md text-sm font-medium transition-colors lg:justify-start lg:px-2.5 ${
                  active ? "bg-sidebar-hover text-white" : "text-sidebar-text hover:bg-sidebar-hover hover:text-white"
                } ${item.href === "/settings" ? "mt-auto" : ""}`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span className="hidden lg:block">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-canvas px-4 pt-[env(safe-area-inset-top)] sm:gap-4 sm:px-8">
          <Link href="/" className="shrink-0 md:hidden" aria-label="ATA Consulting CRM">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" width={32} height={32} className="h-8 w-8 rounded-md border border-line bg-white object-contain" />
          </Link>
          <form onSubmit={handleSearchSubmit} className="relative w-full max-w-sm" role="search">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search leads"
              aria-label="Search leads"
              className="h-9 w-full rounded-md border border-line bg-surface pl-9 pr-3 text-sm focus:border-accent focus:outline-none max-md:h-10"
            />
            <kbd aria-hidden className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-line px-1.5 text-[11px] text-faint md:block">/</kbd>
          </form>

          <div className="relative flex shrink-0 items-center gap-3" ref={notifRef}>
            <Link href="/settings" className="hidden items-center gap-1.5 text-xs text-muted hover:text-ink md:inline-flex">
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${googleEmail ? "bg-ok" : "bg-warn-bar"}`} />
              {googleEmail ?? "Connect Google"}
            </Link>
            <button
              type="button"
              onClick={() => setShowNotif((v) => !v)}
              aria-expanded={showNotif}
              aria-label="Notifications"
              title="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
            >
              <Bell className="h-4 w-4" />
              {alerts.length > 0 && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-danger" />}
            </button>

            {showNotif && (
              <div className="absolute right-0 top-11 w-80 overflow-hidden rounded-lg border border-line bg-surface shadow-pop max-md:fixed max-md:inset-x-3 max-md:top-[3.75rem] max-md:w-auto">
                {alerts.length === 0 ? (
                  <p className="p-4 text-sm text-muted">Nothing needs attention.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {alerts.map((a) => (
                      <li key={a.id}>
                        <Link href={a.href} onClick={() => setShowNotif(false)} className="block px-4 py-3 hover:bg-subtle">
                          <div className="text-sm font-medium">{a.title}</div>
                          <div className="text-xs text-muted">{a.text}</div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </header>

        <WorkNudge />
        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-5 max-md:pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-8 sm:py-6">{children}</main>
      </div>

      {/* Phone navigation: a thumb-reach bar instead of the side rail. */}
      {showMore && (
        <div className="fixed inset-0 z-[35] bg-ink/30 md:hidden" onClick={() => setShowMore(false)}>
          <div
            className="absolute inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] overflow-hidden rounded-xl border border-line bg-surface shadow-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <ul className="divide-y divide-line">
              {MORE_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link href={item.href} aria-current={isActive(item.href) ? "page" : undefined} className="flex h-12 items-center gap-3 px-4 text-sm font-medium hover:bg-subtle">
                      <Icon className="h-4 w-4 text-muted" strokeWidth={1.75} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Link href="/settings" className="flex items-center gap-2 border-t border-line bg-subtle px-4 py-3 text-xs text-muted">
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${googleEmail ? "bg-ok" : "bg-warn-bar"}`} />
              {googleEmail ?? "Connect Google in Settings"}
            </Link>
          </div>
        </div>
      )}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-sidebar pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-6">
          {PRIMARY_TABS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${active ? "text-white" : "text-sidebar-text"}`}
                >
                  <span className={`relative flex h-7 w-10 items-center justify-center rounded-full transition-colors ${active ? "bg-sidebar-hover" : ""}`}>
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                    {item.href === "/leads" && dueCount > 0 && (
                      <span aria-label={`${dueCount} callbacks due`} className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white">
                        {dueCount > 99 ? "99+" : dueCount}
                      </span>
                    )}
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              aria-expanded={showMore}
              onClick={() => setShowMore((v) => !v)}
              className={`flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${moreActive || showMore ? "text-white" : "text-sidebar-text"}`}
            >
              <span className={`flex h-7 w-10 items-center justify-center rounded-full transition-colors ${moreActive || showMore ? "bg-sidebar-hover" : ""}`}>
                <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </span>
              More
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
