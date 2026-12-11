"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Calendar, Check, User } from "lucide-react";
import {
  TODAY_CALENDAR_CALLS,
} from "@/lib/demo-data";
import { useCrm } from "@/components/CrmProvider";

const MONTHLY_REVENUE = [
  { month: "JUN", value: 9200, pct: 64 },
  { month: "JUL", value: 7800, pct: 52 },
  { month: "AUG", value: 10400, pct: 70 },
  { month: "SEP", value: 9600, pct: 66 },
  { month: "OCT", value: 11800, pct: 78 },
  { month: "NOV", value: 12900, pct: 86 },
  { month: "DEC", value: 14850, pct: 95 },
];

const SERVICES_BREAKDOWN = [
  { label: "Local SEO, AEO & GEO", pct: 52, color: "#3B6EFF", offset: 0 },
  { label: "AI Receptionist (Upsell)", pct: 24, color: "#F08A6C", offset: -52 },
  { label: "AI Automation", pct: 14, color: "#FCD97B", offset: -76 },
  { label: "Setup & Audits", pct: 10, color: "#6EE7A0", offset: -90 },
];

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
  const { clients, leads } = useCrm();
  const totalMrr = clients.reduce((sum, c) => sum + c.monthlyRetainer, 0);
  const onboardingCount = clients.filter(
    (c) => c.status === "ONBOARDING"
  ).length;
  const upsellReadyCount = clients.filter(
    (c) => c.status === "UPSELL_READY"
  ).length;

  const [calendarConnected, setCalendarConnected] = useState(false);
  const [todayCalls, setTodayCalls] = useState<TodayCallSummary[]>(() =>
    TODAY_CALENDAR_CALLS.map((c) => ({
      id: c.id,
      time: c.time,
      title: c.title,
    }))
  );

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

  const nextCall = todayCalls[0];

  return (
    <div className="space-y-5">
      {/* Greeting Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Hello, ATA Consulting!
          </h1>
          <p className="text-xs text-[#A1A1AA] mt-1">
            Your day, agency revenue, and 60-day Top-3 → AI Receptionist pipeline.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/leads"
            className="px-3.5 py-2 rounded-xl bg-[#162447] border border-[#3B6EFF]/40 text-xs font-medium text-[#60A5FA] hover:bg-[#1D305E] transition"
          >
            Cold Call Sheet
          </Link>
          <Link
            href="/calendar"
            className="w-9 h-9 rounded-xl bg-[#0E1426] border border-[#3B6EFF]/30 flex items-center justify-center text-[#D4D4D8] hover:border-[#60A5FA] hover:text-white transition"
            title="Google Calendar"
          >
            <Calendar className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Top Row: 2x2 KPI Bento Grid (6 cols) + Revenue Bar Chart (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 min-w-0 grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* White Hero Card with Space Blue Circle */}
          <div className="bento-card-white p-5 flex flex-col justify-between min-h-[156px] min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#3F3F46]">
                Active MRR
              </span>
              <Link
                href="/onboarding"
                className="w-9 h-9 shrink-0 rounded-full bg-[#3B6EFF] text-white flex items-center justify-center hover:scale-105 transition shadow-sm"
                title="View client retainers"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex items-center gap-2.5 my-2 flex-wrap">
              <span className="text-3xl font-bold font-mono-num tracking-tight text-[#0B1021]">
                £{totalMrr.toLocaleString()}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-semibold">
                +18.4%
              </span>
            </div>
            <span className="text-[11px] text-[#52525B]">
              Custom-priced retainers this month
            </span>
          </div>

          {/* Dark KPI 2 */}
          <div className="bento-card p-5 flex flex-col justify-between min-h-[156px] min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A1A1AA]">
                Active Clients
              </span>
              <Link
                href="/onboarding"
                className="w-9 h-9 shrink-0 rounded-full bg-[#162447] border border-[#3B6EFF]/30 text-[#D4D4D8] flex items-center justify-center hover:bg-[#3B6EFF] hover:text-white transition"
                title="View active clients"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex items-center gap-2.5 my-2 flex-wrap">
              <span className="text-3xl font-bold font-mono-num text-white">
                {clients.length}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#193524] text-[#4ADE80] text-[10px] font-semibold">
                +3 new
              </span>
            </div>
            <span className="text-[11px] text-[#8E8E98]">
              Local SEO/AEO/GEO + AI
            </span>
          </div>

          {/* Dark KPI 3 */}
          <div className="bento-card p-5 flex flex-col justify-between min-h-[156px] min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A1A1AA]">
                Sheet Leads Ready
              </span>
              <Link
                href="/leads"
                className="w-9 h-9 shrink-0 rounded-full bg-[#162447] border border-[#3B6EFF]/30 text-[#D4D4D8] flex items-center justify-center hover:bg-[#3B6EFF] hover:text-white transition"
                title="Open Cold Call Sheet"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex items-center gap-2.5 my-2 flex-wrap">
              <span className="text-3xl font-bold font-mono-num text-white">
                {leads.length}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#162447] text-[#60A5FA] text-[10px] font-semibold">
                Synced
              </span>
            </div>
            <span className="text-[11px] text-[#8E8E98]">
              Direct from Google Sheets
            </span>
          </div>

          {/* Dark KPI 4 */}
          <div className="bento-card p-5 flex flex-col justify-between min-h-[156px] min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A1A1AA]">
                AI Upsell Ready
              </span>
              <Link
                href="/onboarding"
                className="w-9 h-9 shrink-0 rounded-full bg-[#162447] border border-[#3B6EFF]/30 text-[#D4D4D8] flex items-center justify-center hover:bg-[#3B6EFF] hover:text-white transition"
                title="View Day-60 upsell pipeline"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex items-center gap-2.5 my-2 flex-wrap">
              <span className="text-3xl font-bold font-mono-num text-white">
                {upsellReadyCount}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#3B2F16] text-[#FCD97B] text-[10px] font-semibold">
                Day 60
              </span>
            </div>
            <span className="text-[11px] text-[#8E8E98]">
              Top 3 hit → AI Receptionist
            </span>
          </div>
        </div>

        {/* Right: Space Blue Revenue Bar Chart matching 2x2 height */}
        <div className="lg:col-span-6 min-w-0 h-full bento-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5 flex-wrap min-w-0">
              <span className="text-sm font-semibold text-white">Revenue</span>
              <span className="text-[11px] text-[#8E8E98]">
                Custom retainers + setup
              </span>
            </div>
            <Link
              href="/onboarding"
              className="w-9 h-9 shrink-0 rounded-full bg-white text-[#0B1021] flex items-center justify-center hover:scale-105 transition"
              title="View revenue breakdown"
            >
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-7 gap-2 sm:gap-3 pt-8 px-1 sm:px-2 mt-2">
            {MONTHLY_REVENUE.map((bar, i) => {
              const isLatest = i === MONTHLY_REVENUE.length - 1;
              return (
                <div
                  key={bar.month}
                  className="min-w-0 flex flex-col items-center gap-2"
                >
                  <div className="relative w-full h-44 flex items-end justify-center">
                    {isLatest && (
                      <span
                        className="absolute left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[#162447] border border-[#3B6EFF]/40 text-[10px] font-mono-num font-semibold text-[#60A5FA] whitespace-nowrap pointer-events-none"
                        style={{ bottom: `calc(${bar.pct}% + 8px)` }}
                      >
                        £{(bar.value / 1000).toFixed(1)}k
                      </span>
                    )}
                    <div
                      className={
                        isLatest
                          ? "w-full max-w-[44px] rounded-t-xl bg-[#60A5FA] shadow-[0_0_16px_rgba(96,165,250,0.4)]"
                          : "w-full max-w-[44px] rounded-t-xl bg-[#3B6EFF]"
                      }
                      style={{ height: `${bar.pct}%` }}
                    />
                  </div>
                  <span
                    className={
                      isLatest
                        ? "text-[10px] text-white font-semibold"
                        : "text-[10px] text-[#8E8E98]"
                    }
                  >
                    {bar.month}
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
                <div className="w-8 h-8 rounded-full bg-[#162447] border border-[#3B6EFF]/30 flex items-center justify-center text-[#60A5FA]">
                  <Check className="w-4 h-4" />
                </div>
                {calendarConnected && (
                  <span className="px-2 py-0.5 rounded-full bg-[#162447] border border-[#3B6EFF]/30 text-[10px] font-medium text-[#60A5FA]">
                    Live
                  </span>
                )}
              </div>
              <Link
                href="/calendar"
                className="sm:hidden w-8 h-8 rounded-full bg-white text-[#0B1021] flex items-center justify-center"
                title="Open My Day Calendar"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="mt-4 min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-3xl font-bold font-mono-num text-white">
                  {todayCalls.length}
                </span>
                <span className="text-sm text-[#D4D4D8]">calls today</span>
              </div>
              <p className="text-[11px] text-[#8E8E98] mt-1 truncate">
                {nextCall ? (
                  <>
                    Next:{" "}
                    <span className="text-[#F08A6C]">
                      {nextCall.time} · {nextCall.title}
                    </span>
                  </>
                ) : (
                  "No Google Calendar calls remaining today"
                )}
              </p>
            </div>
          </div>

          {/* Center Overlapping White Circle */}
          <Link
            href="/calendar"
            className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white text-[#0B1021] items-center justify-center ring-4 ring-[#060813] shadow-lg hover:scale-105 transition"
            title="Open My Day Calendar"
          >
            <ArrowUpRight className="w-4 h-4" />
          </Link>

          {/* Onboarding Card */}
          <div className="bento-card p-5 flex flex-col justify-between min-h-[176px] min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#162447] border border-[#3B6EFF]/30 flex items-center justify-center text-[#D4D4D8]">
              <User className="w-4 h-4" />
            </div>
            <div className="mt-4 min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-3xl font-bold font-mono-num text-white">
                  {onboardingCount}
                </span>
                <span className="text-sm text-[#D4D4D8]">onboarding</span>
              </div>
              <p className="text-[11px] text-[#8E8E98] mt-1 truncate">
                1 client{" "}
                <span className="text-[#F08A6C]">awaiting CMS login</span>
              </p>
            </div>
          </div>
        </div>

        {/* Services Breakdown Donut */}
        <div className="lg:col-span-6 min-w-0 bento-card p-5 flex flex-col justify-between min-h-[176px]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5 flex-wrap min-w-0">
              <span className="text-sm font-semibold text-white">
                Services Breakdown
              </span>
              <span className="text-[11px] text-[#8E8E98]">
                Custom agency pricing
              </span>
            </div>
            <Link
              href="/settings"
              className="w-9 h-9 shrink-0 rounded-full bg-white text-[#0B1021] flex items-center justify-center hover:scale-105 transition"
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
              {SERVICES_BREAKDOWN.map((seg) => (
                <circle
                  key={seg.label}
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
              {SERVICES_BREAKDOWN.map((seg) => (
                <div
                  key={seg.label}
                  className="flex items-center justify-between gap-3 min-w-0"
                >
                  <span className="flex items-center gap-2 text-[#D4D4D8] min-w-0 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate">{seg.label}</span>
                  </span>
                  <span className="font-mono-num text-[#A1A1AA] shrink-0">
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
