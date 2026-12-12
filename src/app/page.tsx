"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Calendar, Check, User } from "lucide-react";
import { useCrm } from "@/components/CrmProvider";

const DONUT_COLORS = ["#2F6F6B", "#C08A3E", "#7FA8A3", "#B8AE9B"];

interface ApiCalendarEvent {
  id: string;
  title: string;
  startAt: string;
  meetLink?: string;
}

interface TodayCallSummary {
  id: string;
  time: string;
  title: string;
  startMs?: number;
}

function formatEventTime(startAt: string): string {
  if (!startAt) return "Scheduled";
  if (!startAt.includes("T")) return "All day";
  const parsed = new Date(startAt);
  if (Number.isNaN(parsed.getTime())) return "Scheduled";
  return parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function isSameLocalDay(isoString: string, reference: Date): boolean {
  if (!isoString) return false;
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return false;
  return (
    parsed.getFullYear() === reference.getFullYear() &&
    parsed.getMonth() === reference.getMonth() &&
    parsed.getDate() === reference.getDate()
  );
}

export default function OverviewPage() {
  const { clients, leads, services } = useCrm();
  const totalMrr = clients.reduce((sum, c) => sum + c.monthlyRetainer, 0);
  const onboardingCount = clients.filter(
    (c) => c.status === "ONBOARDING"
  ).length;
  const upsellReadyCount = clients.filter(
    (c) => c.status === "UPSELL_READY"
  ).length;

  const pipelineBars = useMemo(() => {
    const raw = [
      {
        label: "SHEET",
        value: leads
          .filter((l) => l.stage === "SHEET_LEAD")
          .reduce((s, l) => s + l.customMrr, 0),
      },
      {
        label: "TRYING",
        value: leads
          .filter((l) => l.stage === "ATTEMPTING" || l.stage === "CONNECTED")
          .reduce((s, l) => s + l.customMrr, 0),
      },
      {
        label: "BOOKED",
        value: leads
          .filter((l) => l.stage === "CALL_BOOKED")
          .reduce((s, l) => s + l.customMrr, 0),
      },
      {
        label: "PROPOSAL",
        value: leads
          .filter((l) => l.stage === "PROPOSAL")
          .reduce((s, l) => s + l.customMrr, 0),
      },
      {
        label: "ACTIVE",
        value: totalMrr,
      },
    ];
    const maxVal = Math.max(1, ...raw.map((r) => r.value));
    return raw.map((r) => ({
      ...r,
      pct: r.value === 0 ? 4 : Math.max(10, Math.round((r.value / maxVal) * 90)),
    }));
  }, [leads, totalMrr]);

  const servicesBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of services) counts.set(s.name, 0);
    for (const l of leads) {
      const key = l.servicePitch || "Local SEO, AEO & GEO";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const entries = Array.from(counts.entries()).slice(0, 4);
    const total = entries.reduce((sum, [, c]) => sum + c, 0);
    let offset = 0;
    return entries.map(([label, count], idx) => {
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      const seg = {
        label,
        pct,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
        offset,
      };
      offset -= pct;
      return seg;
    });
  }, [leads, services]);

  const [calendarConnected, setCalendarConnected] = useState(false);
  const [todayCalls, setTodayCalls] = useState<TodayCallSummary[]>([]);

  useEffect(() => {
    let active = true;

    async function fetchTodayCalendar() {
      try {
        const now = new Date();
        const startOfDay = new Date(now);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(now);
        endOfDay.setHours(23, 59, 59, 999);

        const params = new URLSearchParams({
          timeMin: startOfDay.toISOString(),
          timeMax: endOfDay.toISOString(),
        });

        const res = await fetch(`/api/calendar/events?${params.toString()}`);
        if (!res.ok) return;

        const data = (await res.json()) as {
          connected?: boolean;
          events?: ApiCalendarEvent[];
        };

        if (!active) return;

        if (data.connected && Array.isArray(data.events)) {
          setCalendarConnected(true);
          const todaysEvents = data.events
            .filter((ev) => isSameLocalDay(ev.startAt, now))
            .map((ev) => ({
              id: ev.id,
              time: formatEventTime(ev.startAt),
              title: ev.title || "Untitled Call",
              startMs: ev.startAt.includes("T")
                ? new Date(ev.startAt).getTime()
                : undefined,
            }));
          setTodayCalls(todaysEvents);
        }
      } catch {
        // Fall back silently to demo schedule when not connected
      }
    }

    fetchTodayCalendar();
    return () => {
      active = false;
    };
  }, []);

  // First call that hasn't started yet; demo rows (no timestamp) fall back to the first.
  const nextCall = useMemo(() => {
    const now = Date.now();
    return (
      todayCalls.find((c) => c.startMs === undefined || c.startMs >= now) ??
      undefined
    );
  }, [todayCalls]);

  const awaitingCms = useMemo(
    () =>
      clients.filter((c) =>
        c.tasks.some((t) => !t.completed && /cms/i.test(t.title))
      ).length,
    [clients]
  );

  return (
    <div className="space-y-5">
      {/* Greeting Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
            Hello, ATA Consulting!
          </h1>
          <p className="text-xs text-muted mt-1">
            Your day, agency revenue, and 60-day Top-3 → AI Receptionist pipeline.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/leads"
            className="px-3.5 py-2 rounded-xl bg-accent-soft border border-line text-xs font-medium text-accent hover:bg-accent-soft transition"
          >
            Cold Call Sheet
          </Link>
          <Link
            href="/calendar"
            className="w-9 h-9 rounded-xl bg-surface border border-line flex items-center justify-center text-ink hover:border-accent hover:text-ink transition"
            title="Google Calendar"
          >
            <Calendar className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Top Row: 2x2 KPI Bento Grid (6 cols) + Revenue Bar Chart (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 min-w-0 grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Hero card: primary teal */}
          <div className="bento-card-accent p-5 flex flex-col justify-between min-h-[156px] min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white/90">
                Active MRR
              </span>
              <Link
                href="/onboarding"
                className="w-9 h-9 shrink-0 rounded-full bg-white text-accent flex items-center justify-center hover:scale-105 transition"
                title="View client retainers"
                aria-label="View client retainers"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex items-center gap-2.5 my-2 flex-wrap">
              <span className="text-3xl font-bold font-mono-num tracking-tight text-white">
                £{totalMrr.toLocaleString()}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-semibold">
                {clients.length} retainer{clients.length === 1 ? "" : "s"}
              </span>
            </div>
            <span className="text-[11px] text-white/80">
              Custom-priced retainers this month
            </span>
          </div>

          {/* KPI 2 */}
          <div className="bento-card p-5 flex flex-col justify-between min-h-[156px] min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted">
                Active Clients
              </span>
              <Link
                href="/onboarding"
                className="w-9 h-9 shrink-0 rounded-full bg-accent-soft border border-line text-ink flex items-center justify-center hover:bg-accent hover:text-white transition"
                title="View active clients"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex items-center gap-2.5 my-2 flex-wrap">
              <span className="text-3xl font-bold font-mono-num text-ink">
                {clients.length}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-ok-soft text-ok text-[10px] font-semibold">
                {onboardingCount} onboarding
              </span>
            </div>
            <span className="text-[11px] text-muted">
              Local SEO/AEO/GEO + AI
            </span>
          </div>

          {/* KPI 3 */}
          <div className="bento-card p-5 flex flex-col justify-between min-h-[156px] min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted">
                Sheet Leads Ready
              </span>
              <Link
                href="/leads"
                className="w-9 h-9 shrink-0 rounded-full bg-accent-soft border border-line text-ink flex items-center justify-center hover:bg-accent hover:text-white transition"
                title="Open Cold Call Sheet"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex items-center gap-2.5 my-2 flex-wrap">
              <span className="text-3xl font-bold font-mono-num text-ink">
                {leads.length}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-accent-soft text-accent text-[10px] font-semibold">
                Synced
              </span>
            </div>
            <span className="text-[11px] text-muted">
              Direct from Google Sheets
            </span>
          </div>

          {/* KPI 4 */}
          <div className="bento-card p-5 flex flex-col justify-between min-h-[156px] min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted">
                AI Upsell Ready
              </span>
              <Link
                href="/onboarding"
                className="w-9 h-9 shrink-0 rounded-full bg-accent-soft border border-line text-ink flex items-center justify-center hover:bg-accent hover:text-white transition"
                title="View Day-60 upsell pipeline"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex items-center gap-2.5 my-2 flex-wrap">
              <span className="text-3xl font-bold font-mono-num text-ink">
                {upsellReadyCount}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-warn-soft text-warn text-[10px] font-semibold">
                Day 60
              </span>
            </div>
            <span className="text-[11px] text-muted">
              Top 3 hit → AI Receptionist
            </span>
          </div>
        </div>

        {/* Right: Revenue Bar Chart matching 2x2 height */}
        <div className="lg:col-span-6 min-w-0 h-full bento-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5 flex-wrap min-w-0">
              <span className="text-sm font-semibold text-ink">Pipeline &amp; MRR</span>
              <span className="text-[11px] text-muted">
                Live custom retainers by stage
              </span>
            </div>
            <Link
              href="/onboarding"
              className="w-9 h-9 shrink-0 rounded-full bg-accent text-white flex items-center justify-center hover:scale-105 transition"
              title="View revenue breakdown"
            >
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-5 gap-2 sm:gap-3 pt-8 px-1 sm:px-2 mt-2">
            {pipelineBars.map((bar, i) => {
              const isLatest = i === pipelineBars.length - 1;
              return (
                <div
                  key={bar.label}
                  className="min-w-0 flex flex-col items-center gap-2"
                >
                  <div className="relative w-full h-44 flex items-end justify-center">
                    <span
                      className="absolute left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-accent-soft border border-line text-[10px] font-mono-num font-semibold text-accent whitespace-nowrap pointer-events-none"
                      style={{ bottom: `calc(${bar.pct}% + 6px)` }}
                    >
                      £{bar.value >= 1000 ? `${(bar.value / 1000).toFixed(1)}k` : bar.value}
                    </span>
                    <div
                      className={
                        isLatest
                          ? "w-full max-w-[44px] rounded-t-xl bg-accent"
                          : "w-full max-w-[44px] rounded-t-xl bg-accent/35"
                      }
                      style={{ height: `${bar.pct}%` }}
                    />
                  </div>
                  <span
                    className={
                      isLatest
                        ? "text-[10px] text-ink font-semibold"
                        : "text-[10px] text-muted"
                    }
                  >
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: My Day Split Cards (6 cols) + Services Donut (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-5 relative">
          {/* My Day — Google Calendar Calls Today */}
          <div className="bento-card p-5 flex flex-col justify-between min-h-[176px] min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-accent-soft border border-line flex items-center justify-center text-accent">
                  <Check className="w-4 h-4" />
                </div>
                {calendarConnected && (
                  <span className="px-2 py-0.5 rounded-full bg-accent-soft border border-line text-[10px] font-medium text-accent">
                    Live
                  </span>
                )}
              </div>
              <Link
                href="/calendar"
                className="sm:hidden w-8 h-8 rounded-full bg-accent text-white flex items-center justify-center"
                title="Open My Day Calendar"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="mt-4 min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-3xl font-bold font-mono-num text-ink">
                  {todayCalls.length}
                </span>
                <span className="text-sm text-ink">calls today</span>
              </div>
              <p className="text-[11px] text-muted mt-1 truncate">
                {nextCall ? (
                  <>
                    Next:{" "}
                    <span className="text-accent font-medium">
                      {nextCall.time} · {nextCall.title}
                    </span>
                  </>
                ) : (
                  "No Google Calendar calls remaining today"
                )}
              </p>
            </div>
          </div>

          {/* Center overlapping circle */}
          <Link
            href="/calendar"
            className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-accent text-white items-center justify-center ring-4 ring-canvas shadow-md hover:scale-105 transition"
            title="Open My Day Calendar"
          >
            <ArrowUpRight className="w-4 h-4" />
          </Link>

          {/* Onboarding Card */}
          <div className="bento-card p-5 flex flex-col justify-between min-h-[176px] min-w-0">
            <div className="w-8 h-8 rounded-full bg-accent-soft border border-line flex items-center justify-center text-ink">
              <User className="w-4 h-4" />
            </div>
            <div className="mt-4 min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-3xl font-bold font-mono-num text-ink">
                  {onboardingCount}
                </span>
                <span className="text-sm text-ink">onboarding</span>
              </div>
              <p className="text-[11px] text-muted mt-1 truncate">
                {awaitingCms} client{awaitingCms === 1 ? "" : "s"}{" "}
                <span className="text-danger">awaiting CMS login</span>
              </p>
            </div>
          </div>
        </div>

        {/* Services Breakdown Donut */}
        <div className="lg:col-span-6 min-w-0 bento-card p-5 flex flex-col justify-between min-h-[176px]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5 flex-wrap min-w-0">
              <span className="text-sm font-semibold text-ink">
                Services Breakdown
              </span>
              <span className="text-[11px] text-muted">
                Live pipeline &amp; client mix
              </span>
            </div>
            <Link
              href="/settings"
              className="w-9 h-9 shrink-0 rounded-full bg-accent text-white flex items-center justify-center hover:scale-105 transition"
              title="Manage Services"
            >
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6 mt-3">
            <svg
              className="w-28 h-28 shrink-0 -rotate-90"
              viewBox="0 0 36 36"
              aria-label="Services Breakdown Donut Chart"
            >
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="#EAE3D2"
                strokeWidth="5"
              />
              {servicesBreakdown.map((seg) => (
                <circle
                  key={seg.label}
                  pathLength={100}
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="5"
                  strokeDasharray={`${seg.pct} 100`}
                  strokeDashoffset={seg.offset}
                />
              ))}
            </svg>

            <div className="space-y-2.5 text-xs w-full min-w-0">
              {servicesBreakdown.map((seg) => (
                <div
                  key={seg.label}
                  className="flex items-center justify-between gap-3 min-w-0"
                >
                  <span className="flex items-center gap-2 text-ink min-w-0 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate">{seg.label}</span>
                  </span>
                  <span className="font-mono-num text-muted shrink-0">
                    {seg.pct}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
