"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { TODAY_CALENDAR_CALLS } from "@/lib/demo-data";
import {
  Calendar as CalIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  List,
  LayoutGrid,
  Plus,
  RefreshCw,
  Trash2,
  Video,
  CheckCircle2,
  Sparkles,
  CalendarDays,
} from "lucide-react";

type CallType = "Discovery" | "Onboarding" | "AI Upsell" | "Follow-Up";
type ViewMode = "month" | "agenda" | "day";

interface CalEventItem {
  id: string;
  title: string;
  startAt: string;
  endAt?: string;
  meetLink: string;
  description: string;
  htmlLink?: string;
  isDemo?: boolean;
}

interface AuthStatusState {
  loading: boolean;
  configured: boolean;
  connected: boolean;
  email: string | null;
}

const CALL_TYPES: CallType[] = ["Discovery", "Onboarding", "AI Upsell", "Follow-Up"];
const DURATIONS = [15, 30, 45, 60] as const;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDateKeyToDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function getEventDateKey(startAt: string, fallbackKey: string): string {
  if (!startAt) return fallbackKey;
  if (/^\d{4}-\d{2}-\d{2}$/.test(startAt)) {
    return startAt;
  }
  const parsed = new Date(startAt);
  if (!Number.isNaN(parsed.getTime())) {
    return toLocalDateKey(parsed);
  }
  return fallbackKey;
}

function formatEventTime(startAt: string, endAt?: string): string {
  if (!startAt) return "Scheduled";
  if (/^\d{4}-\d{2}-\d{2}$/.test(startAt)) return "All day";
  const start = new Date(startAt);
  if (Number.isNaN(start.getTime())) return startAt;

  const startStr = start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (endAt) {
    const end = new Date(endAt);
    if (!Number.isNaN(end.getTime())) {
      const endStr = end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      return `${startStr} – ${endStr}`;
    }
  }
  return startStr;
}

function detectCallCategory(ev: CalEventItem): "ai" | "onboarding" | "discovery" {
  const haystack = `${ev.title} ${ev.description}`.toLowerCase();
  if (haystack.includes("upsell") || haystack.includes("ai ") || haystack.includes("receptionist")) {
    return "ai";
  }
  if (haystack.includes("onboarding") || haystack.includes("kickoff")) {
    return "onboarding";
  }
  return "discovery";
}

function getCategoryStyles(category: "ai" | "onboarding" | "discovery") {
  switch (category) {
    case "ai":
      return {
        dot: "bg-[#34D399]",
        chip: "bg-[#34D399]/15 text-[#6EE7B7] border-[#34D399]/30",
        accent: "border-l-[#34D399]",
        label: "AI Upsell",
      };
    case "onboarding":
      return {
        dot: "bg-[#FB7185]",
        chip: "bg-[#FB7185]/15 text-[#FDA4AF] border-[#FB7185]/30",
        accent: "border-l-[#FB7185]",
        label: "Onboarding",
      };
    default:
      return {
        dot: "bg-[#3B6EFF]",
        chip: "bg-[#3B6EFF]/20 text-[#93C5FD] border-[#3B6EFF]/35",
        accent: "border-l-[#3B6EFF]",
        label: "Discovery",
      };
  }
}

export default function CalendarPage() {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toLocalDateKey(today), [today]);

  const [authStatus, setAuthStatus] = useState<AuthStatusState>({
    loading: true,
    configured: false,
    connected: false,
    email: null,
  });

  const [events, setEvents] = useState<CalEventItem[]>(() =>
    TODAY_CALENDAR_CALLS.map((c) => ({
      id: c.id,
      title: c.title,
      startAt: c.time,
      meetLink: c.meetLink,
      description: `${c.eventType} · ${c.companyName}`,
      isDemo: true,
    }))
  );

  const [currentMonth, setCurrentMonth] = useState<Date>(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [loadingEvents, setLoadingEvents] = useState(false);

  // Booking form state
  const [title, setTitle] = useState("");
  const [formDate, setFormDate] = useState(todayKey);
  const [startTime, setStartTime] = useState("10:00");
  const [duration, setDuration] = useState<number>(30);
  const [callType, setCallType] = useState<CallType>("Discovery");
  const [attendeeEmail, setAttendeeEmail] = useState("");
  const [booking, setBooking] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone?: "info" | "error" } | null>(null);

  const notify = useCallback((text: string, tone: "info" | "error" = "info") => {
    setToast({ text, tone });
    setTimeout(() => setToast(null), 3200);
  }, []);

  // Build 42-day calendar grid for currentMonth
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const startOffset = firstOfMonth.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);

    const days: { date: Date; key: string; inMonth: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      days.push({
        date: d,
        key: toLocalDateKey(d),
        inMonth: d.getMonth() === month,
      });
    }
    return days;
  }, [currentMonth]);

  const loadAuthStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/status");
      const data = await res.json();
      setAuthStatus({
        loading: false,
        configured: Boolean(data.configured),
        connected: Boolean(data.connected),
        email: data.email ?? null,
      });
      return Boolean(data.connected);
    } catch {
      setAuthStatus((prev) => ({ ...prev, loading: false }));
      return false;
    }
  }, []);

  const loadCalendar = useCallback(
    async (monthRef?: Date) => {
      const targetMonth = monthRef ?? currentMonth;
      const start = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), -7);
      const end = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 14);

      setLoadingEvents(true);
      try {
        const params = new URLSearchParams({
          timeMin: start.toISOString(),
          timeMax: end.toISOString(),
        });
        const res = await fetch(`/api/calendar/events?${params.toString()}`);
        const data = await res.json();
        if (data.connected) {
          setAuthStatus((prev) => ({ ...prev, connected: true, loading: false }));
          setEvents(Array.isArray(data.events) ? data.events : []);
        }
      } catch {
        // Keep current/fallback events on network error
      } finally {
        setLoadingEvents(false);
      }
    },
    [currentMonth]
  );

  useEffect(() => {
    loadAuthStatus();
  }, [loadAuthStatus]);

  useEffect(() => {
    loadCalendar(currentMonth);
  }, [currentMonth, loadCalendar]);

  const handleSelectDay = (dateKey: string) => {
    setSelectedDate(dateKey);
    setFormDate(dateKey);
  };

  const handlePrevMonth = () => {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleJumpToday = () => {
    const now = new Date();
    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    const key = toLocalDateKey(now);
    setSelectedDate(key);
    setFormDate(key);
  };

  // Group events by YYYY-MM-DD
  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalEventItem[]>();
    for (const ev of events) {
      const key = getEventDateKey(ev.startAt, todayKey);
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [events, todayKey]);

  const selectedDayEvents = useMemo(
    () => eventsByDay.get(selectedDate) ?? [],
    [eventsByDay, selectedDate]
  );

  const monthAgendaEvents = useMemo(() => {
    const y = currentMonth.getFullYear();
    const m = String(currentMonth.getMonth() + 1).padStart(2, "0");
    const prefix = `${y}-${m}-`;
    return events
      .map((ev) => ({ ev, key: getEventDateKey(ev.startAt, todayKey) }))
      .filter((item) => item.key.startsWith(prefix))
      .sort((a, b) => a.key.localeCompare(b.key));
  }, [events, currentMonth, todayKey]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      notify("Please enter a call title or client name.", "error");
      return;
    }

    const [hourStr, minStr] = startTime.split(":");
    const start = parseDateKeyToDate(formDate);
    start.setHours(Number(hourStr || 10), Number(minStr || 0), 0, 0);
    const end = new Date(start.getTime() + duration * 60000);

    const summary = `[${callType}] ${title.trim()}`;
    const description = `Call Type: ${callType} · Duration: ${duration}m · Booked via ATA Consulting CRM`;

    setBooking(true);
    try {
      const res = await fetch("/api/calendar/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary,
          startIso: start.toISOString(),
          endIso: end.toISOString(),
          attendeeEmail: attendeeEmail.trim() || undefined,
          description,
        }),
      });
      const data = await res.json();
      if (res.ok && data.event) {
        notify("Booked on Google Calendar with Google Meet link!");
        setTitle("");
        setAttendeeEmail("");
        setSelectedDate(formDate);
        await loadCalendar(currentMonth);
        return;
      }
      notify(data.error || "Connect Google Calendar above to book live Meet calls.", "error");
    } catch {
      notify("Network error while booking Google Calendar event.", "error");
    } finally {
      setBooking(false);
    }
  };

  const handleDeleteEvent = async (ev: CalEventItem) => {
    if (ev.isDemo) {
      setEvents((prev) => prev.filter((item) => item.id !== ev.id));
      notify("Removed sample call from view.");
      return;
    }

    setDeletingId(ev.id);
    try {
      const res = await fetch(`/api/calendar/events?eventId=${encodeURIComponent(ev.id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        notify("Event deleted from Google Calendar.");
        await loadCalendar(currentMonth);
      } else {
        const data = await res.json().catch(() => ({}));
        notify(data.error || "Could not delete Google Calendar event.", "error");
      }
    } catch {
      notify("Failed to delete event.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const monthLabel = currentMonth.toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });

  const selectedDateLabel = parseDateKeyToDate(selectedDate).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Google Calendar
          </h1>
          <p className="text-xs text-[#8E9BB8] mt-1">
            Schedule discovery, onboarding, and AI upsell calls with instant Google Meet links.
          </p>
        </div>
        <button
          onClick={() => loadCalendar(currentMonth)}
          disabled={loadingEvents}
          className="px-3.5 py-2 rounded-xl bg-[#0E1426] border border-[#3B6EFF]/25 text-xs text-[#60A5FA] hover:border-[#3B6EFF]/50 flex items-center gap-1.5 disabled:opacity-60 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingEvents ? "animate-spin" : ""}`} />
          Refresh Calendar
        </button>
      </div>

      {/* 1. Direct Google Calendar Connection Banner */}
      {authStatus.loading ? (
        <div className="rounded-[20px] p-4 bg-[#0E1426]/80 border border-[#3B6EFF]/20 flex items-center gap-3 text-xs text-[#8E9BB8]">
          <RefreshCw className="w-4 h-4 text-[#60A5FA] animate-spin" />
          Checking Google Calendar connection...
        </div>
      ) : !authStatus.connected ? (
        <div className="rounded-[20px] p-5 bg-gradient-to-r from-[#162447]/95 via-[#0E1426]/95 to-[#1E3A8A]/45 border border-[#3B6EFF]/45 shadow-[0_8px_32px_rgba(59,110,255,0.2)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#3B6EFF]/20 border border-[#60A5FA]/35 flex items-center justify-center shrink-0">
              <CalIcon className="w-5 h-5 text-[#60A5FA]" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-white">
                  Connect Google Calendar
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[#3B6EFF]/20 text-[#93C5FD] text-[10px] font-semibold border border-[#3B6EFF]/35">
                  Demo Preview Active
                </span>
              </div>
              <p className="text-xs text-[#A1AEC9] leading-relaxed">
                Live calendar events, two-way sync, and automatic Google Meet link booking require Google OAuth.
              </p>
            </div>
          </div>
          <a
            href="/api/auth/google"
            className="px-4 py-2.5 rounded-xl bg-[#3B6EFF] hover:bg-[#2E5CE6] text-white text-xs font-semibold flex items-center justify-center gap-2 shrink-0 shadow-lg shadow-[#3B6EFF]/25 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Connect Google Calendar
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      ) : (
        <div className="bento-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-[#3B6EFF]/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#34D399]/15 border border-[#34D399]/35 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 text-[#34D399]" />
            </div>
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-xs font-medium text-white truncate">
                {authStatus.email ?? "Google Account Connected"}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#34D399]/15 text-[#6EE7B7] border border-[#34D399]/30 text-[10px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] animate-pulse" />
                Live Synced
              </span>
            </div>
          </div>
          <button
            onClick={() => loadCalendar(currentMonth)}
            disabled={loadingEvents}
            className="px-3 py-1.5 rounded-lg bg-[#090D1C] border border-[#3B6EFF]/25 text-[11px] text-[#60A5FA] hover:border-[#3B6EFF]/50 flex items-center gap-1.5 disabled:opacity-60 transition"
          >
            <RefreshCw className={`w-3 h-3 ${loadingEvents ? "animate-spin" : ""}`} />
            Sync Now
          </button>
        </div>
      )}

      {/* 2. Main Bento Grid: Left 8 cols (Month Grid + Agenda) / Right 4 cols (Selected Day + Booking Form) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns */}
        <div className="lg:col-span-8 min-w-0 space-y-5">
          <div className="bento-card p-5 space-y-4">
            {/* Calendar Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#3B6EFF]/15">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-semibold text-white">
                  {monthLabel}
                </h2>
                <div className="flex items-center gap-1 ml-2">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    aria-label="Previous month"
                    className="p-1.5 rounded-lg bg-[#090D1C] border border-[#3B6EFF]/20 text-[#A1AEC9] hover:text-white hover:border-[#3B6EFF]/45 transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleJumpToday}
                    className="px-2.5 py-1 rounded-lg bg-[#090D1C] border border-[#3B6EFF]/20 text-[11px] font-medium text-[#60A5FA] hover:border-[#3B6EFF]/45 transition"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    aria-label="Next month"
                    className="p-1.5 rounded-lg bg-[#090D1C] border border-[#3B6EFF]/20 text-[#A1AEC9] hover:text-white hover:border-[#3B6EFF]/45 transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* View Mode Toggle + Legend */}
              <div className="flex items-center gap-3 flex-wrap">
                <div className="hidden sm:flex items-center gap-2.5 text-[10px] text-[#8E9BB8]">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#3B6EFF]" /> Discovery
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#FB7185]" /> Onboarding
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#34D399]" /> AI Upsell
                  </span>
                </div>

                <div className="inline-flex rounded-xl bg-[#090D1C] border border-[#3B6EFF]/20 p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode("month")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition ${
                      viewMode === "month"
                        ? "bg-[#3B6EFF] text-white"
                        : "text-[#8E9BB8] hover:text-white"
                    }`}
                  >
                    <LayoutGrid className="w-3 h-3" />
                    Month
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("agenda")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition ${
                      viewMode === "agenda"
                        ? "bg-[#3B6EFF] text-white"
                        : "text-[#8E9BB8] hover:text-white"
                    }`}
                  >
                    <List className="w-3 h-3" />
                    Agenda
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("day")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition ${
                      viewMode === "day"
                        ? "bg-[#3B6EFF] text-white"
                        : "text-[#8E9BB8] hover:text-white"
                    }`}
                  >
                    <CalendarDays className="w-3 h-3" />
                    Day
                  </button>
                </div>
              </div>
            </div>

            {/* Month Grid View */}
            {viewMode === "month" && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-7 gap-1.5 text-center">
                  {WEEKDAYS.map((day) => (
                    <div
                      key={day}
                      className="text-[10px] font-semibold uppercase tracking-wider text-[#7C88A6] py-1"
                    >
                      {day}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {calendarDays.map(({ date, key, inMonth }) => {
                    const dayEvents = eventsByDay.get(key) ?? [];
                    const isToday = key === todayKey;
                    const isSelected = key === selectedDate;

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleSelectDay(key)}
                        className={`min-h-[82px] sm:min-h-[96px] p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition min-w-0 ${
                          isSelected
                            ? "bg-[#162447]/80 border-[#3B6EFF] shadow-[0_0_0_1px_rgba(59,110,255,0.4)]"
                            : inMonth
                            ? "bg-[#090D1C]/85 border-[#3B6EFF]/15 hover:border-[#3B6EFF]/40"
                            : "bg-[#060813]/50 border-white/5 opacity-45 hover:opacity-75"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full gap-1">
                          <span
                            className={`font-mono-num text-[11px] font-semibold w-6 h-6 rounded-full flex items-center justify-center ${
                              isToday
                                ? "bg-[#3B6EFF] text-white"
                                : isSelected
                                ? "text-white"
                                : "text-[#CBD5E1]"
                            }`}
                          >
                            {date.getDate()}
                          </span>
                          {dayEvents.length > 0 && (
                            <div className="flex items-center gap-0.5">
                              {dayEvents.slice(0, 3).map((ev) => {
                                const st = getCategoryStyles(detectCallCategory(ev));
                                return (
                                  <span
                                    key={ev.id}
                                    className={`w-1.5 h-1.5 rounded-full ${st.dot}`}
                                  />
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="space-y-1 w-full mt-1">
                          {dayEvents.slice(0, 2).map((ev) => {
                            const st = getCategoryStyles(detectCallCategory(ev));
                            return (
                              <div
                                key={ev.id}
                                className={`px-1.5 py-0.5 rounded-md border text-[9px] font-medium truncate ${st.chip}`}
                                title={ev.title}
                              >
                                {ev.title}
                              </div>
                            );
                          })}
                          {dayEvents.length > 2 && (
                            <div className="text-[9px] text-[#60A5FA] font-medium pl-1">
                              +{dayEvents.length - 2} more
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Agenda View (Full Month) */}
            {viewMode === "agenda" && (
              <div className="space-y-2.5">
                {monthAgendaEvents.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#8E9BB8]">
                    No events scheduled in {monthLabel}. Select any day to book a call.
                  </div>
                ) : (
                  monthAgendaEvents.map(({ ev, key }) => {
                    const st = getCategoryStyles(detectCallCategory(ev));
                    const dayStr = parseDateKeyToDate(key).toLocaleDateString("en-GB", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    });
                    return (
                      <div
                        key={ev.id}
                        className={`p-3.5 rounded-2xl bg-[#090D1C] border border-[#3B6EFF]/20 border-l-4 ${st.accent} flex flex-wrap items-center justify-between gap-3`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-semibold text-white">
                              {dayStr}
                            </span>
                            <span className="font-mono-num text-[11px] text-[#60A5FA]">
                              {formatEventTime(ev.startAt, ev.endAt)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[9px] font-semibold ${st.chip}`}
                            >
                              {st.label}
                            </span>
                          </div>
                          <div className="text-sm font-medium text-white truncate">
                            {ev.title}
                          </div>
                          {ev.description && (
                            <div className="text-xs text-[#8E9BB8] truncate">
                              {ev.description}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {ev.meetLink && (
                            <a
                              href={ev.meetLink}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-1.5 rounded-xl bg-[#3B6EFF] text-white text-xs font-medium flex items-center gap-1.5 hover:bg-[#2E5CE6] transition"
                            >
                              <Video className="w-3.5 h-3.5" />
                              Join Meet
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(ev)}
                            disabled={deletingId === ev.id}
                            aria-label="Delete event"
                            className="p-2 rounded-xl bg-[#0E1426] border border-white/10 text-[#8E9BB8] hover:text-[#FB7185] hover:border-[#FB7185]/40 disabled:opacity-50 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Day View */}
            {viewMode === "day" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    {selectedDateLabel}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#162447] text-[#60A5FA] text-[10px] font-semibold">
                    {selectedDayEvents.length} {selectedDayEvents.length === 1 ? "Call" : "Calls"}
                  </span>
                </div>
                {selectedDayEvents.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#8E9BB8]">
                    No calls scheduled for {selectedDateLabel}. Use the form on the right to book one.
                  </div>
                ) : (
                  selectedDayEvents.map((ev) => {
                    const st = getCategoryStyles(detectCallCategory(ev));
                    return (
                      <div
                        key={ev.id}
                        className={`p-4 rounded-2xl bg-[#090D1C] border border-[#3B6EFF]/20 border-l-4 ${st.accent} flex flex-wrap items-center justify-between gap-3`}
                      >
                        <div className="space-y-1 min-w-0">
                          <span className="font-mono-num text-xs font-semibold text-[#60A5FA]">
                            {formatEventTime(ev.startAt, ev.endAt)}
                          </span>
                          <div className="text-sm font-medium text-white">{ev.title}</div>
                          {ev.description && (
                            <div className="text-xs text-[#8E9BB8]">{ev.description}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {ev.meetLink && (
                            <a
                              href={ev.meetLink}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-2 rounded-xl bg-[#3B6EFF] text-white text-xs font-medium flex items-center gap-1.5 hover:bg-[#2E5CE6] transition"
                            >
                              <Video className="w-3.5 h-3.5" />
                              Join Meet
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(ev)}
                            disabled={deletingId === ev.id}
                            aria-label="Delete event"
                            className="p-2 rounded-xl bg-[#0E1426] border border-white/10 text-[#8E9BB8] hover:text-[#FB7185] hover:border-[#FB7185]/40 disabled:opacity-50 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Compact Month Agenda below Month Grid */}
          {viewMode === "month" && (
            <div className="bento-card p-5 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#3B6EFF]/15">
                <span className="text-sm font-semibold text-white">
                  {monthLabel} Agenda
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#162447] text-[#60A5FA] text-[10px] font-semibold">
                  {monthAgendaEvents.length} Events
                </span>
              </div>
              {monthAgendaEvents.length === 0 ? (
                <p className="text-xs text-[#8E9BB8] py-2">
                  No calls scheduled in {monthLabel} yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {monthAgendaEvents.slice(0, 6).map(({ ev, key }) => {
                    const st = getCategoryStyles(detectCallCategory(ev));
                    const dayStr = parseDateKeyToDate(key).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    });
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => handleSelectDay(key)}
                        className={`p-3 rounded-xl bg-[#090D1C] border border-[#3B6EFF]/20 border-l-4 ${st.accent} text-left hover:border-[#3B6EFF]/45 transition min-w-0`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="font-mono-num font-semibold text-[#60A5FA]">
                            {dayStr} · {formatEventTime(ev.startAt)}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded border ${st.chip}`}>
                            {st.label}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-white truncate mt-1">
                          {ev.title}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right 4 Columns: Selected Day Agenda + Book Call Form */}
        <div className="lg:col-span-4 min-w-0 space-y-5">
          {/* Selected Day Agenda */}
          <div className="bento-card p-5 space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-[#3B6EFF]/15">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#7C88A6] font-semibold">
                  Selected Day Agenda
                </span>
                <h3 className="text-sm font-semibold text-white mt-0.5">
                  {selectedDateLabel}
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-[#162447] text-[#60A5FA] text-[10px] font-semibold">
                {selectedDayEvents.length} {selectedDayEvents.length === 1 ? "Call" : "Calls"}
              </span>
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="py-5 text-center space-y-1">
                <p className="text-xs text-[#8E9BB8]">No calls scheduled on this day.</p>
                <p className="text-[11px] text-[#60A5FA]">
                  Book a call below — date is pre-filled.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedDayEvents.map((ev) => {
                  const st = getCategoryStyles(detectCallCategory(ev));
                  return (
                    <div
                      key={ev.id}
                      className={`p-3.5 rounded-2xl bg-[#090D1C] border border-[#3B6EFF]/20 border-l-4 ${st.accent} space-y-2`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[11px] font-mono-num font-semibold text-[#60A5FA]">
                            <Clock className="w-3 h-3 shrink-0" />
                            {formatEventTime(ev.startAt, ev.endAt)}
                          </div>
                          <div className="text-xs font-semibold text-white mt-1 break-words">
                            {ev.title}
                          </div>
                          {ev.description && (
                            <div className="text-[11px] text-[#8E9BB8] mt-0.5 line-clamp-2">
                              {ev.description}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev)}
                          disabled={deletingId === ev.id}
                          title="Delete event"
                          aria-label="Delete event"
                          className="p-1.5 rounded-lg bg-[#0E1426] border border-white/10 text-[#8E9BB8] hover:text-[#FB7185] hover:border-[#FB7185]/40 shrink-0 disabled:opacity-50 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        {ev.meetLink && (
                          <a
                            href={ev.meetLink}
                            target="_blank"
                            rel="noreferrer"
                            className="flex-1 py-1.5 px-3 rounded-xl bg-[#3B6EFF] text-white text-[11px] font-medium flex items-center justify-center gap-1.5 hover:bg-[#2E5CE6] transition"
                          >
                            <Video className="w-3.5 h-3.5" />
                            Join Meet
                          </a>
                        )}
                        {ev.htmlLink && (
                          <a
                            href={ev.htmlLink}
                            target="_blank"
                            rel="noreferrer"
                            className="py-1.5 px-2.5 rounded-xl bg-[#0E1426] border border-[#3B6EFF]/25 text-[#A1AEC9] hover:text-white text-[11px] flex items-center gap-1 transition"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Book Call on Google Calendar Form */}
          <form onSubmit={handleBook} className="bento-card p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#3B6EFF]/15">
              <CalIcon className="w-4 h-4 text-[#60A5FA]" />
              <span className="text-sm font-semibold text-white">
                Book Call on Google Calendar
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#A1AEC9]">Call Title / Client</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Manchester HAVC Ltd"
                className="w-full bg-[#060813] border border-[#3B6EFF]/25 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#7C88A6] focus:outline-none focus:border-[#3B6EFF]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-[#A1AEC9]">Date</label>
                <input
                  type="date"
                  value={formDate}
                  onChange={(e) => {
                    setFormDate(e.target.value);
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                  className="w-full bg-[#060813] border border-[#3B6EFF]/25 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#3B6EFF]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#A1AEC9]">Start Time</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full bg-[#060813] border border-[#3B6EFF]/25 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#3B6EFF]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#A1AEC9]">Duration</label>
              <div className="grid grid-cols-4 gap-1.5">
                {DURATIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDuration(mins)}
                    className={`py-1.5 rounded-xl text-xs font-medium border transition ${
                      duration === mins
                        ? "bg-[#3B6EFF] border-[#3B6EFF] text-white"
                        : "bg-[#060813] border-[#3B6EFF]/20 text-[#A1AEC9] hover:border-[#3B6EFF]/45"
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#A1AEC9]">Call Type</label>
              <div className="grid grid-cols-2 gap-1.5">
                {CALL_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setCallType(type)}
                    className={`py-1.5 px-2.5 rounded-xl text-xs font-medium border transition ${
                      callType === type
                        ? "bg-[#162447] border-[#60A5FA] text-white"
                        : "bg-[#060813] border-[#3B6EFF]/20 text-[#A1AEC9] hover:border-[#3B6EFF]/45"
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#A1AEC9]">
                Client Email (optional Google Meet invite)
              </label>
              <input
                type="email"
                value={attendeeEmail}
                onChange={(e) => setAttendeeEmail(e.target.value)}
                placeholder="owner@company.co.uk"
                className="w-full bg-[#060813] border border-[#3B6EFF]/25 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#7C88A6] focus:outline-none focus:border-[#3B6EFF]"
              />
            </div>

            <button
              type="submit"
              disabled={booking}
              className="w-full py-2.5 rounded-xl bg-white text-[#0B1021] text-xs font-semibold hover:bg-[#E2E8F0] flex items-center justify-center gap-1.5 disabled:opacity-60 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              {booking ? "Booking on Google Calendar..." : "Book Call & Create Meet Link"}
            </button>
          </form>
        </div>
      </div>

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xl ${
            toast.tone === "error"
              ? "bg-[#FB7185] text-[#0B1021]"
              : "bg-white text-[#0B1021]"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
