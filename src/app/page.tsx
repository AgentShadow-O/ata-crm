import Link from "next/link";
import { ArrowUpRight, Calendar, Check, User } from "lucide-react";
import {
  INITIAL_CLIENTS,
  INITIAL_LEADS,
  TODAY_CALENDAR_CALLS,
} from "@/lib/demo-data";

const MONTHLY_REVENUE = [
  { month: "JUN", value: 9200, pct: 64 },
  { month: "JUL", value: 7800, pct: 52 },
  { month: "AUG", value: 10400, pct: 70 },
  { month: "SEP", value: 9600, pct: 66 },
  { month: "OCT", value: 11800, pct: 78 },
  { month: "NOV", value: 12900, pct: 86 },
  { month: "DEC", value: 14850, pct: 95 },
];

export default function OverviewPage() {
  const totalMrr = INITIAL_CLIENTS.reduce((sum, c) => sum + c.monthlyRetainer, 0);
  const onboardingCount = INITIAL_CLIENTS.filter(
    (c) => c.status === "ONBOARDING"
  ).length;
  const upsellReadyCount = INITIAL_CLIENTS.filter(
    (c) => c.status === "UPSELL_READY"
  ).length;

  return (
    <div className="space-y-5">
      {/* Greeting Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Hello, ATA Consulting!
          </h1>
          <p className="text-xs text-[#8E8E98] mt-1">
            Your day, agency revenue, and 60-day Top-3 → AI Receptionist pipeline.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/leads"
            className="px-3.5 py-2 rounded-xl bg-[#162447] border border-[#3B6EFF]/40 text-xs font-medium text-[#60A5FA] hover:bg-[#1D305E] transition"
          >
            Cold Call Sheet
          </Link>
          <Link
            href="/calendar"
            className="w-9 h-9 rounded-xl bg-[#16161A] border border-[#242429] flex items-center justify-center text-[#D4D4D8] hover:border-[#3B6EFF] transition"
            title="Google Calendar"
          >
            <Calendar className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Top Row: 2x2 KPI Bento Grid + Revenue Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* White Hero Card with Space Blue Circle */}
          <div className="bento-card-white p-5 flex flex-col justify-between min-h-[148px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#52525B]">
                Active MRR
              </span>
              <Link
                href="/onboarding"
                className="w-9 h-9 rounded-full bg-[#3B6EFF] text-white flex items-center justify-center hover:scale-105 transition"
                title="View client retainers"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex items-center gap-2.5 my-2">
              <span className="text-3xl font-bold font-mono-num tracking-tight">
                £{totalMrr.toLocaleString()}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-semibold">
                +18.4%
              </span>
            </div>
            <span className="text-[11px] text-[#71717A]">
              Custom-priced retainers this month
            </span>
          </div>

          {/* Dark KPI 2 */}
          <div className="bento-card p-5 flex flex-col justify-between min-h-[148px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#A1A1AA]">
                Active Clients
              </span>
              <Link
                href="/onboarding"
                className="w-9 h-9 rounded-full bg-[#222228] text-[#D4D4D8] flex items-center justify-center hover:bg-[#3B6EFF] hover:text-white transition"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex items-center gap-2.5 my-2">
              <span className="text-3xl font-bold font-mono-num text-white">
                {INITIAL_CLIENTS.length}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#193524] text-[#4ADE80] text-[10px] font-semibold">
                +3 new
              </span>
            </div>
            <span className="text-[11px] text-[#71717A]">
              Local SEO/AEO/GEO + AI
            </span>
          </div>

          {/* Dark KPI 3 */}
          <div className="bento-card p-5 flex flex-col justify-between min-h-[148px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#A1A1AA]">
                Sheet Leads Ready
              </span>
              <Link
                href="/leads"
                className="w-9 h-9 rounded-full bg-[#222228] text-[#D4D4D8] flex items-center justify-center hover:bg-[#3B6EFF] hover:text-white transition"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex items-center gap-2.5 my-2">
              <span className="text-3xl font-bold font-mono-num text-white">
                {INITIAL_LEADS.length}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#162447] text-[#60A5FA] text-[10px] font-semibold">
                Synced
              </span>
            </div>
            <span className="text-[11px] text-[#71717A]">
              Direct from Google Sheets
            </span>
          </div>

          {/* Dark KPI 4 */}
          <div className="bento-card p-5 flex flex-col justify-between min-h-[148px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#A1A1AA]">
                AI Upsell Ready
              </span>
              <Link
                href="/onboarding"
                className="w-9 h-9 rounded-full bg-[#222228] text-[#D4D4D8] flex items-center justify-center hover:bg-[#3B6EFF] hover:text-white transition"
              >
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex items-center gap-2.5 my-2">
              <span className="text-3xl font-bold font-mono-num text-white">
                {upsellReadyCount}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#3B2F16] text-[#FCD97B] text-[10px] font-semibold">
                Day 60
              </span>
            </div>
            <span className="text-[11px] text-[#71717A]">
              Top 3 hit → AI Receptionist
            </span>
          </div>
        </div>

        {/* Right: Space Blue Revenue Bar Chart */}
        <div className="lg:col-span-6 bento-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-baseline gap-2.5">
              <span className="text-sm font-semibold text-white">Revenue</span>
              <span className="text-[11px] text-[#71717A]">
                Custom retainers + setup
              </span>
            </div>
            <Link
              href="/onboarding"
              className="w-9 h-9 rounded-full bg-white text-[#111113] flex items-center justify-center hover:scale-105 transition"
            >
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-7 gap-3 items-end h-48 pt-8 px-2">
            {MONTHLY_REVENUE.map((bar, i) => (
              <div
                key={bar.month}
                className="flex flex-col items-center gap-2 h-full justify-end relative"
              >
                {i === MONTHLY_REVENUE.length - 1 && (
                  <span className="absolute -top-6 px-2 py-0.5 rounded-md bg-[#162447] border border-[#3B6EFF]/40 text-[10px] font-mono-num text-[#60A5FA] whitespace-nowrap">
                    £{(bar.value / 1000).toFixed(1)}k
                  </span>
                )}
                <div
                  className={
                    i === MONTHLY_REVENUE.length - 1
                      ? "w-full rounded-t-xl bg-[#60A5FA] shadow-[0_0_16px_rgba(96,165,250,0.4)]"
                      : "w-full rounded-t-xl bg-[#3B6EFF]"
                  }
                  style={{ height: `${bar.pct}%` }}
                />
                <span
                  className={
                    i === MONTHLY_REVENUE.length - 1
                      ? "text-[10px] text-white font-semibold"
                      : "text-[10px] text-[#71717A]"
                  }
                >
                  {bar.month}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: My Day Split Cards + Services Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 grid grid-cols-2 gap-4 relative">
          <div className="bento-card p-5 flex flex-col justify-between min-h-[168px]">
            <div className="w-8 h-8 rounded-full bg-[#222228] flex items-center justify-center text-[#D4D4D8]">
              <Check className="w-4 h-4" />
            </div>
            <div className="mt-4">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold font-mono-num text-white">
                  {TODAY_CALENDAR_CALLS.length}
                </span>
                <span className="text-sm text-[#A1A1AA]">calls today</span>
              </div>
              <p className="text-[11px] text-[#71717A] mt-1">
                Next:{" "}
                <span className="text-[#F08A6C]">
                  {TODAY_CALENDAR_CALLS[0].time} · Manchester HAVC
                </span>
              </p>
            </div>
          </div>

          {/* Center Overlapping White Circle */}
          <Link
            href="/calendar"
            className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white text-[#111113] items-center justify-center shadow-lg hover:scale-105 transition"
            title="Open My Day Calendar"
          >
            <ArrowUpRight className="w-4 h-4" />
          </Link>

          <div className="bento-card p-5 flex flex-col justify-between min-h-[168px]">
            <div className="w-8 h-8 rounded-full bg-[#222228] flex items-center justify-center text-[#D4D4D8]">
              <User className="w-4 h-4" />
            </div>
            <div className="mt-4">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold font-mono-num text-white">
                  {onboardingCount}
                </span>
                <span className="text-sm text-[#A1A1AA]">onboarding</span>
              </div>
              <p className="text-[11px] text-[#71717A] mt-1">
                1 client <span className="text-[#F08A6C]">awaiting CMS login</span>
              </p>
            </div>
          </div>
        </div>

        {/* Services Breakdown Donut */}
        <div className="lg:col-span-6 bento-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-baseline gap-2.5">
              <span className="text-sm font-semibold text-white">
                Services Breakdown
              </span>
              <span className="text-[11px] text-[#71717A]">
                Custom agency pricing
              </span>
            </div>
            <Link
              href="/settings"
              className="w-9 h-9 rounded-full bg-white text-[#111113] flex items-center justify-center hover:scale-105 transition"
              title="Manage Services"
            >
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6 mt-3">
            <svg className="w-28 h-28 shrink-0 -rotate-90" viewBox="0 0 36 36">
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="#3B6EFF"
                strokeWidth="5"
                strokeDasharray="52 100"
                strokeDashoffset="0"
              />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="#F08A6C"
                strokeWidth="5"
                strokeDasharray="24 100"
                strokeDashoffset="-52"
              />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="#FCD97B"
                strokeWidth="5"
                strokeDasharray="14 100"
                strokeDashoffset="-76"
              />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="#6EE7A0"
                strokeWidth="5"
                strokeDasharray="10 100"
                strokeDashoffset="-90"
              />
            </svg>

            <div className="space-y-2 text-xs w-full">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#D4D4D8]">
                  <span className="w-2 h-2 rounded-full bg-[#3B6EFF]" />
                  Local SEO, AEO & GEO
                </span>
                <span className="font-mono-num text-[#8E8E98]">52%</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#D4D4D8]">
                  <span className="w-2 h-2 rounded-full bg-[#F08A6C]" />
                  AI Receptionist (Upsell)
                </span>
                <span className="font-mono-num text-[#8E8E98]">24%</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#D4D4D8]">
                  <span className="w-2 h-2 rounded-full bg-[#FCD97B]" />
                  AI Automation
                </span>
                <span className="font-mono-num text-[#8E8E98]">14%</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#D4D4D8]">
                  <span className="w-2 h-2 rounded-full bg-[#6EE7A0]" />
                  Setup & Audits
                </span>
                <span className="font-mono-num text-[#8E8E98]">10%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
