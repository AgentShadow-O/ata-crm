"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCrm } from "@/components/CrmProvider";
import {
  EmptyState,
  PageHeader,
  Panel,
  Progress,
  StatStrip,
  buttonClass,
  money,
} from "@/components/ui";
import { Performance } from "@/components/Performance";
import type { LeadRecord } from "@/lib/demo-data";
import { isCallbackDue } from "@/lib/leads";

const CALLBACK_LIMIT = 8;
const SERVICE_COLORS = ["bg-accent", "bg-warn-bar", "bg-ok", "bg-line-strong"];
const textLink = "text-xs font-medium text-accent hover:underline max-md:-my-2.5 max-md:inline-block max-md:py-2.5";

interface ApiCalendarEvent {
  id: string;
  title: string;
  startAt: string;
  meetLink?: string;
}

interface TodayCall {
  id: string;
  time: string;
  title: string;
  meetLink?: string;
  startMs?: number;
}

type CalendarState = "loading" | "disconnected" | "error" | "connected";

function formatEventTime(startAt: string): string {
  if (!startAt) return "Scheduled";
  if (!startAt.includes("T")) return "All day";
  const parsed = new Date(startAt);
  if (Number.isNaN(parsed.getTime())) return "Scheduled";
  return parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function isSameLocalDay(isoString: string, reference: Date): boolean {
  if (!isoString) return false;
  // A date-only value parses as UTC midnight, which is the previous day west of UTC.
  const parsed = new Date(isoString.includes("T") ? isoString : `${isoString}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return false;
  return (
    parsed.getFullYear() === reference.getFullYear() &&
    parsed.getMonth() === reference.getMonth() &&
    parsed.getDate() === reference.getDate()
  );
}

// The bootstrap route fills these in when the sheet has no value; don't show them as data.
const ownerOf = (l: LeadRecord) =>
  l.ownerName === "Owner / Director" || l.ownerName === "Owner" ? "" : l.ownerName;
const phoneOf = (l: LeadRecord) => (l.phone === "Not listed" ? "" : l.phone);

const sumMrr = (list: LeadRecord[]) => list.reduce((s, l) => s + l.customMrr, 0);

export default function TodayPage() {
  const { clients, leads, leadsLoaded } = useCrm();
  const totalMrr = clients.reduce((sum, c) => sum + c.monthlyRetainer, 0);
  const onboardingCount = clients.filter((c) => c.status === "ONBOARDING").length;
  const upsellReadyCount = clients.filter((c) => c.status === "UPSELL_READY").length;
  const awaitingCms = clients.filter((c) =>
    c.tasks.some((t) => !t.completed && /cms/i.test(t.title))
  ).length;

  // Set on the client only, so the server render can't disagree about the date.
  const [today, setToday] = useState<string | null>(null);
  const [calendarState, setCalendarState] = useState<CalendarState>("loading");
  const [todayCalls, setTodayCalls] = useState<TodayCall[]>([]);

  useEffect(() => {
    let active = true;
    const now = new Date();
    setToday(now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }));

    async function fetchTodayCalendar() {
      try {
        const startOfDay = new Date(now);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(now);
        endOfDay.setHours(23, 59, 59, 999);

        const params = new URLSearchParams({
          timeMin: startOfDay.toISOString(),
          timeMax: endOfDay.toISOString(),
        });

        const res = await fetch(`/api/calendar/events?${params.toString()}`);
        const data = (await res.json()) as {
          connected?: boolean;
          events?: ApiCalendarEvent[];
        };

        if (!active) return;

        if (!res.ok || !data.connected || !Array.isArray(data.events)) {
          // The route answers 5xx when Google is linked but the fetch itself failed.
          setCalendarState(res.ok ? "disconnected" : "error");
          return;
        }

        setTodayCalls(
          data.events
            .filter((ev) => isSameLocalDay(ev.startAt, now))
            .map((ev) => ({
              id: ev.id,
              time: formatEventTime(ev.startAt),
              title: ev.title || "Untitled call",
              meetLink: ev.meetLink,
              startMs: ev.startAt.includes("T") ? new Date(ev.startAt).getTime() : undefined,
            }))
            .sort((a, b) => (a.startMs ?? 0) - (b.startMs ?? 0))
        );
        setCalendarState("connected");
      } catch {
        if (active) setCalendarState("error");
      }
    }

    fetchTodayCalendar();
    return () => {
      active = false;
    };
  }, []);

  // Undated first, then oldest.
  const dueLeads = useMemo(
    () =>
      leads
        .filter((l) => isCallbackDue(l))
        .sort((a, b) => (a.nextActionAt ?? "").localeCompare(b.nextActionAt ?? "")),
    [leads]
  );

  const pipeline = useMemo(() => {
    const at = (...stages: LeadRecord["stage"][]) => leads.filter((l) => stages.includes(l.stage));
    const booked = at("CALL_BOOKED");
    const proposal = at("PROPOSAL");
    // Early stages carry placeholder prices, so they have no value.
    const rows: { label: string; count: number; value?: number }[] = [
      { label: "Sheet lead", count: at("SHEET_LEAD").length },
      { label: "Trying", count: at("ATTEMPTING", "CONNECTED").length },
      { label: "Call booked", count: booked.length, value: sumMrr(booked) },
      { label: "Proposal", count: proposal.length, value: sumMrr(proposal) },
      { label: "Active", count: clients.length, value: totalMrr },
    ];
    const max = Math.max(1, ...rows.map((r) => r.count));
    return rows.map((r) => ({ ...r, pct: (r.count / max) * 100 }));
  }, [leads, clients.length, totalMrr]);

  const serviceMix = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of leads) {
      if (l.servicePitch) counts.set(l.servicePitch, (counts.get(l.servicePitch) ?? 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    // One colour per segment: fold anything past the palette into "Other".
    const entries =
      sorted.length > SERVICE_COLORS.length
        ? [
            ...sorted.slice(0, SERVICE_COLORS.length - 1),
            ["Other", sorted.slice(SERVICE_COLORS.length - 1).reduce((s, [, c]) => s + c, 0)] as [string, number],
          ]
        : sorted;
    const total = entries.reduce((s, [, c]) => s + c, 0);
    return entries.map(([label, count], i) => ({
      label,
      count,
      pct: (count / total) * 100,
      color: SERVICE_COLORS[i],
    }));
  }, [leads]);

  if (!leadsLoaded) {
    return (
      <div className="space-y-6">
        <PageHeader title="Today" meta={today ?? " "} />
        <p role="status" className="text-sm text-muted">Loading</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Today"
        meta={today ?? " "}
        actions={
          <Link href="/leads?view=due" className={buttonClass("primary")}>
            Open call queue
          </Link>
        }
      />

      <StatStrip
        items={[
          { label: "Active MRR", value: money(totalMrr), href: "/onboarding" },
          {
            label: "Active clients",
            value: clients.length,
            hint: onboardingCount > 0 ? `${onboardingCount} onboarding` : undefined,
            href: "/onboarding",
          },
          { label: "Leads in sheet", value: leads.length, href: "/leads" },
          { label: "Day-60 upsell ready", value: upsellReadyCount, href: "/onboarding" },
        ]}
      />

      {/* On a phone the things to act on come first and the analytics follow. */}
      <div className="max-lg:order-last">
        <Performance />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Panel
            title="Callbacks due"
            flush
            actions={
              dueLeads.length > 0 && (
                <Link href="/leads?view=due" className={textLink}>
                  View all <span className="tabular">{dueLeads.length}</span>
                </Link>
              )
            }
          >
            {dueLeads.length === 0 ? (
              <EmptyState
                title="No callbacks due"
                action={
                  <Link href="/leads" className={buttonClass("secondary", "sm")}>
                    Open leads
                  </Link>
                }
              />
            ) : (
              <ul className="divide-y divide-line">
                {dueLeads.slice(0, CALLBACK_LIMIT).map((lead) => {
                  const owner = ownerOf(lead);
                  const phone = phoneOf(lead);
                  return (
                    <li key={lead.id} className="flex min-h-[48px] items-center justify-between gap-4 px-5 py-2 hover:bg-subtle/60">
                      <Link href="/leads?view=due" className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{lead.companyName}</div>
                        {owner && <div className="truncate text-xs text-muted">{owner}</div>}
                      </Link>
                      {phone ? (
                        <a
                          href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                          aria-label={`Call ${lead.companyName} on ${phone}`}
                          className="tabular shrink-0 text-sm text-accent hover:underline"
                        >
                          {phone}
                        </a>
                      ) : (
                        <span className="shrink-0 text-xs text-faint">No phone number</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel
            title="Calls today"
            flush
            actions={
              <Link href="/calendar" className={textLink}>
                Open calendar
              </Link>
            }
          >
            {calendarState === "loading" ? (
              <p role="status" className="px-5 py-4 text-sm text-muted">
                Loading calendar
              </p>
            ) : calendarState === "disconnected" ? (
              <EmptyState
                title="Google Calendar not connected"
                action={
                  <Link href="/settings" className={buttonClass("secondary", "sm")}>
                    Connect Google
                  </Link>
                }
              />
            ) : calendarState === "error" ? (
              <EmptyState
                title="Calendar could not be loaded"
                action={
                  <Link href="/settings" className={buttonClass("secondary", "sm")}>
                    Check connection
                  </Link>
                }
              />
            ) : todayCalls.length === 0 ? (
              <EmptyState title="No calls on the calendar today" />
            ) : (
              <ul className="divide-y divide-line">
                {todayCalls.map((call) => (
                  <li key={call.id} className="flex min-h-[48px] items-center gap-4 px-5 py-2 hover:bg-subtle/60">
                    <span className="tabular w-16 shrink-0 text-sm text-muted">{call.time}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{call.title}</span>
                    {call.meetLink && (
                      <a
                        href={call.meetLink}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Join Meet for ${call.title}`}
                        className={buttonClass("secondary", "sm")}
                      >
                        Join Meet
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel
            title="Pipeline by stage"
            actions={
              <Link href="/pipeline" className={textLink}>
                Open pipeline
              </Link>
            }
          >
            <ul className="space-y-3">
              {pipeline.map((row) => (
                <li key={row.label}>
                  <div className="mb-1 grid grid-cols-[1fr_3rem_5rem] items-baseline gap-2 text-sm">
                    <span className="truncate">{row.label}</span>
                    <span className="tabular text-right font-medium">{row.count}</span>
                    <span className="tabular text-right text-muted">
                      {row.value === undefined ? "" : money(row.value)}
                    </span>
                  </div>
                  <Progress pct={row.pct} />
                </li>
              ))}
            </ul>
          </Panel>

          <Panel
            title="Clients in sprint"
            flush
            actions={
              <Link href="/onboarding" className={textLink}>
                Open clients
              </Link>
            }
          >
            {awaitingCms > 0 && (
              <p className="border-b border-line px-5 py-2 text-xs text-warn">
                <span className="tabular">{awaitingCms}</span> awaiting CMS login
              </p>
            )}
            {clients.length === 0 ? (
              <EmptyState title="No clients yet" body="Won deals appear here." />
            ) : (
              <ul className="divide-y divide-line">
                {clients.map((c) => (
                  <li key={c.id} className="px-5 py-3">
                    <div className="mb-1.5 flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-sm font-medium">{c.companyName}</span>
                      <span className="tabular shrink-0 text-xs text-muted">
                        Day {c.dayCount}/{c.targetDays}
                      </span>
                    </div>
                    <Progress
                      pct={(c.dayCount / c.targetDays) * 100}
                      tone={c.status === "UPSELL_READY" ? "warn" : "accent"}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title="Services"
            actions={
              <Link href="/settings" className={textLink}>
                Manage services
              </Link>
            }
            flush={serviceMix.length === 0}
          >
            {serviceMix.length === 0 ? (
              <EmptyState title="No leads yet" body="The service mix appears once leads are synced." />
            ) : (
              <>
                <div aria-hidden className="flex h-2 gap-px overflow-hidden rounded-sm bg-subtle">
                  {serviceMix.map((s) => (
                    <div key={s.label} className={s.color} style={{ width: `${s.pct}%` }} />
                  ))}
                </div>
                <ul className="mt-3 space-y-2">
                  {serviceMix.map((s) => (
                    <li key={s.label} className="flex items-center gap-2 text-sm">
                      <span aria-hidden className={`h-2 w-2 shrink-0 rounded-sm ${s.color}`} />
                      <span className="min-w-0 flex-1 truncate">{s.label}</span>
                      <span className="tabular shrink-0 text-muted">{s.count}</span>
                      <span className="tabular w-10 shrink-0 text-right text-muted">{Math.round(s.pct)}%</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
