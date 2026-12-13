"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, RefreshCw, Trash2, Video } from "lucide-react";
import { useCrm } from "@/components/CrmProvider";
import {
  Button,
  buttonClass,
  EmptyState,
  inputClass,
  PageHeader,
  Panel,
  Segmented,
  Status,
  Toast,
} from "@/components/ui";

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
}

const CALL_TYPES: CallType[] = ["Discovery", "Onboarding", "AI Upsell", "Follow-Up"];
const DURATIONS = [15, 30, 45, 60];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const VIEWS: { value: ViewMode; label: string }[] = [
  { value: "month", label: "Month" },
  { value: "agenda", label: "Agenda" },
  { value: "day", label: "Day" },
];

const CATEGORIES = {
  discovery: { tone: "accent", dot: "bg-accent", label: "Call" },
  onboarding: { tone: "warn", dot: "bg-warn-bar", label: "Onboarding" },
  ai: { tone: "ok", dot: "bg-ok", label: "AI upsell" },
} as const;

function categoryOf(ev: CalEventItem) {
  const text = `${ev.title} ${ev.description}`.toLowerCase();
  if (/\bupsell\b|\bai\b|receptionist/.test(text)) return CATEGORIES.ai;
  if (/onboarding|kickoff/.test(text)) return CATEGORIES.onboarding;
  return CATEGORIES.discovery;
}

function toDateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function fromDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

const isDateOnly = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

function eventDateKey(startAt: string, fallbackKey: string): string {
  if (isDateOnly(startAt)) return startAt;
  const parsed = new Date(startAt);
  return startAt && !Number.isNaN(parsed.getTime()) ? toDateKey(parsed) : fallbackKey;
}

function formatEventTime(startAt: string, endAt?: string): string {
  if (!startAt) return "Scheduled";
  if (isDateOnly(startAt)) return "All day";
  const time = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const start = new Date(startAt);
  if (Number.isNaN(start.getTime())) return startAt;
  const end = endAt ? new Date(endAt) : null;
  return end && !Number.isNaN(end.getTime()) ? `${time(start)} – ${time(end)}` : time(start);
}

const formatDate = (key: string, options: Intl.DateTimeFormatOptions) =>
  fromDateKey(key).toLocaleDateString("en-GB", options);

const callCount = (n: number) => `${n} ${n === 1 ? "call" : "calls"}`;

function EventRow({
  ev,
  deleting,
  onDelete,
  date,
}: {
  ev: CalEventItem;
  deleting: boolean;
  onDelete: (ev: CalEventItem) => void;
  /** Shown above the time in multi-day lists. */
  date?: React.ReactNode;
}) {
  const category = categoryOf(ev);
  const iconButton = `${buttonClass("ghost", "sm")} w-7 !px-0`;
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 py-3">
      <div className="min-w-0 flex-1 basis-48">
        {date}
        <div className="flex flex-wrap items-center gap-x-3 text-xs">
          <span className="tabular font-medium text-ink">{formatEventTime(ev.startAt, ev.endAt)}</span>
          <Status tone={category.tone}>{category.label}</Status>
        </div>
        <div className="mt-0.5 break-words text-sm font-medium">{ev.title}</div>
        {ev.description && <div className="line-clamp-2 break-words text-xs text-muted">{ev.description}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {ev.meetLink && (
          <a href={ev.meetLink} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}>
            <Video className="h-3.5 w-3.5" />
            Join Meet
          </a>
        )}
        {ev.htmlLink && (
          <a
            href={ev.htmlLink}
            target="_blank"
            rel="noreferrer"
            aria-label="Open in Google Calendar"
            title="Open in Google Calendar"
            className={iconButton}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        <button
          type="button"
          onClick={() => onDelete(ev)}
          disabled={deleting}
          aria-label="Delete event"
          title="Delete event"
          className={`${iconButton} hover:!text-danger`}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted">
      {label}
      {children}
    </label>
  );
}

export default function CalendarPage() {
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const { googleAuth } = useCrm();

  const [events, setEvents] = useState<CalEventItem[]>([]);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [loadingEvents, setLoadingEvents] = useState(false);

  // Booking form
  const [title, setTitle] = useState("");
  const [formDate, setFormDate] = useState(todayKey);
  const [startTime, setStartTime] = useState("10:00");
  const [duration, setDuration] = useState(30);
  const [callType, setCallType] = useState<CallType>("Discovery");
  const [attendeeEmail, setAttendeeEmail] = useState("");
  const [booking, setBooking] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [toast, setToast] = useState<{ text: string; tone: "neutral" | "danger" } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notify = useCallback((text: string, tone: "neutral" | "danger" = "neutral") => {
    setToast({ text, tone });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);
  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  // Six full weeks, starting on the Sunday on or before the 1st.
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    return Array.from({ length: 42 }, (_, i) => {
      const date = new Date(year, month, 1 - currentMonth.getDay() + i);
      return { date, key: toDateKey(date), inMonth: date.getMonth() === month };
    });
  }, [currentMonth]);

  const requestSeq = useRef(0);
  const loadCalendar = useCallback(async () => {
    const start = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), -7);
    const end = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 14);
    const seq = ++requestSeq.current;

    setLoadingEvents(true);
    try {
      const params = new URLSearchParams({ timeMin: start.toISOString(), timeMax: end.toISOString() });
      const res = await fetch(`/api/calendar/events?${params.toString()}`);
      const data = await res.json();
      if (seq !== requestSeq.current) return; // a newer month request won
      if (data.connected) {
        setEvents(Array.isArray(data.events) ? data.events : []);
      } else if (data.error) {
        notify("Could not load Google Calendar. Try reconnecting in Settings.", "danger");
      }
    } catch {
      // Keep the current events on a network error.
    } finally {
      if (seq === requestSeq.current) setLoadingEvents(false);
    }
  }, [currentMonth, notify]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  const selectDay = (key: string) => {
    setSelectedDate(key);
    setFormDate(key);
  };

  const shiftMonth = (by: number) =>
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + by, 1));

  const jumpToToday = () => {
    const now = new Date();
    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    selectDay(toDateKey(now));
  };

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalEventItem[]>();
    for (const ev of events) {
      const key = eventDateKey(ev.startAt, todayKey);
      map.set(key, [...(map.get(key) ?? []), ev]);
    }
    return map;
  }, [events, todayKey]);

  const selectedDayEvents = eventsByDay.get(selectedDate) ?? [];

  const monthAgendaEvents = useMemo(() => {
    const prefix = toDateKey(currentMonth).slice(0, 8);
    return events
      .map((ev) => ({ ev, key: eventDateKey(ev.startAt, todayKey) }))
      .filter((item) => item.key.startsWith(prefix))
      .sort((a, b) => a.key.localeCompare(b.key));
  }, [events, currentMonth, todayKey]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return notify("Enter a call title or client name.", "danger");
    if (!formDate || !startTime) return notify("Choose a date and start time.", "danger");

    const [hours, minutes] = startTime.split(":");
    const start = fromDateKey(formDate);
    start.setHours(Number(hours || 10), Number(minutes || 0), 0, 0);
    if (Number.isNaN(start.getTime())) return notify("That date or time isn't valid.", "danger");
    const end = new Date(start.getTime() + duration * 60000);

    setBooking(true);
    try {
      const res = await fetch("/api/calendar/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: `[${callType}] ${title.trim()}`,
          startIso: start.toISOString(),
          endIso: end.toISOString(),
          attendeeEmail: attendeeEmail.trim() || undefined,
          description: `Call Type: ${callType} · Duration: ${duration}m · Booked via ATA Consulting CRM`,
        }),
      });
      const data = await res.json();
      if (res.ok && data.event) {
        notify("Booked on Google Calendar with a Meet link.");
        setTitle("");
        setAttendeeEmail("");
        setSelectedDate(formDate);
        await loadCalendar();
        return;
      }
      notify(data.error || "Connect Google Calendar to book calls with a Meet link.", "danger");
    } catch {
      notify("Network error while booking the event.", "danger");
    } finally {
      setBooking(false);
    }
  };

  const handleDelete = async (ev: CalEventItem) => {
    if (!window.confirm(`Delete "${ev.title}" from Google Calendar?`)) return;
    setDeletingId(ev.id);
    try {
      const res = await fetch(`/api/calendar/events?eventId=${encodeURIComponent(ev.id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        notify("Event deleted from Google Calendar.");
        await loadCalendar();
      } else {
        const data = await res.json().catch(() => ({}));
        notify(data.error || "Could not delete the event.", "danger");
      }
    } catch {
      notify("Failed to delete the event.", "danger");
    } finally {
      setDeletingId(null);
    }
  };

  const monthLabel = currentMonth.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const selectedDateLabel = formatDate(selectedDate, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const selectedDayList =
    selectedDayEvents.length === 0 ? (
      <EmptyState title="No calls on this day" />
    ) : (
      <ul className="divide-y divide-line">
        {selectedDayEvents.map((ev) => (
          <EventRow key={ev.id} ev={ev} deleting={deletingId === ev.id} onDelete={handleDelete} />
        ))}
      </ul>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar"
        meta={
          !googleAuth.loaded
            ? "Checking Google Calendar connection..."
            : googleAuth.connected
              ? (googleAuth.email ?? "Google account connected")
              : undefined
        }
        actions={
          <Button onClick={() => loadCalendar()} disabled={loadingEvents}>
            <RefreshCw className={`h-3.5 w-3.5 ${loadingEvents ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        }
      />

      {googleAuth.loaded && !googleAuth.connected && (
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">Google Calendar is not connected</p>
              <p className="text-sm text-muted">Connect to see events and book calls with a Meet link.</p>
            </div>
            <a href="/api/auth/google" className={buttonClass("primary")}>
              Connect Google Calendar
            </a>
          </div>
        </Panel>
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel
          flush
          title={monthLabel}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => shiftMonth(-1)} aria-label="Previous month">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button size="sm" onClick={jumpToToday}>
                  Today
                </Button>
                <Button variant="ghost" size="sm" onClick={() => shiftMonth(1)} aria-label="Next month">
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <Segmented label="Calendar view" options={VIEWS} value={viewMode} onChange={setViewMode} />
            </div>
          }
        >
          {viewMode === "month" && (
            <>
              <div className="grid grid-cols-7 border-b border-line">
                {WEEKDAYS.map((day) => (
                  <div key={day} className="py-2 text-center text-xs font-medium text-muted">
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-px bg-line">
                {calendarDays.map(({ date, key, inMonth }) => {
                  const dayEvents = eventsByDay.get(key) ?? [];
                  const isSelected = key === selectedDate;
                  const isToday = key === todayKey;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => selectDay(key)}
                      aria-pressed={isSelected}
                      aria-current={isToday ? "date" : undefined}
                      aria-label={`${formatDate(key, { weekday: "long", day: "numeric", month: "long" })}, ${callCount(dayEvents.length)}`}
                      className={`flex min-h-[56px] min-w-0 flex-col items-stretch gap-1 overflow-hidden p-1.5 text-left focus-visible:-outline-offset-2 sm:min-h-[112px] sm:p-2 ${
                        isSelected ? "bg-accent-soft" : `hover:bg-subtle ${inMonth ? "bg-surface" : "bg-canvas"}`
                      }`}
                    >
                      <span
                        className={`tabular flex h-6 w-6 items-center justify-center self-start rounded-md text-xs ${
                          isToday
                            ? "border border-accent font-semibold text-accent"
                            : inMonth
                              ? "font-medium text-ink"
                              : "text-faint"
                        }`}
                      >
                        {date.getDate()}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="flex flex-wrap gap-0.5 sm:hidden">
                          {dayEvents.slice(0, 3).map((ev) => (
                            <span key={ev.id} className={`h-1.5 w-1.5 rounded-full ${categoryOf(ev).dot}`} />
                          ))}
                        </span>
                      )}
                      {dayEvents.slice(0, 2).map((ev) => (
                        <span key={ev.id} title={ev.title} className="hidden min-w-0 items-center gap-1.5 text-xs sm:flex">
                          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${categoryOf(ev).dot}`} />
                          <span className="truncate">{ev.title}</span>
                        </span>
                      ))}
                      {dayEvents.length > 2 && (
                        <span className="hidden text-xs text-muted sm:block">+{dayEvents.length - 2} more</span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-4 border-t border-line px-5 py-2.5">
                {Object.values(CATEGORIES).map((category) => (
                  <Status key={category.label} tone={category.tone}>
                    {category.label}
                  </Status>
                ))}
              </div>
            </>
          )}

          {viewMode === "agenda" &&
            (monthAgendaEvents.length === 0 ? (
              <EmptyState title={`No calls in ${monthLabel}`} />
            ) : (
              <ul className="divide-y divide-line">
                {monthAgendaEvents.map(({ ev, key }) => (
                  <EventRow
                    key={ev.id}
                    ev={ev}
                    deleting={deletingId === ev.id}
                    onDelete={handleDelete}
                    date={
                      <button
                        type="button"
                        onClick={() => selectDay(key)}
                        aria-pressed={key === selectedDate}
                        className={`mb-0.5 text-xs font-medium hover:underline ${key === selectedDate ? "text-accent" : "text-muted"}`}
                      >
                        {formatDate(key, { weekday: "short", day: "numeric", month: "short" })}
                      </button>
                    }
                  />
                ))}
              </ul>
            ))}

          {viewMode === "day" && (
            <>
              <h3 className="border-b border-line px-5 py-2.5 text-sm font-medium">{selectedDateLabel}</h3>
              {selectedDayList}
            </>
          )}
        </Panel>

        <div className="min-w-0 space-y-6">
          {/* Day view already lists the selected day in the main panel. */}
          {viewMode !== "day" && (
            <Panel
              flush
              title={selectedDateLabel}
              actions={<span className="tabular text-xs text-muted">{callCount(selectedDayEvents.length)}</span>}
            >
              {selectedDayList}
            </Panel>
          )}

          <Panel title="Book a call">
            <form onSubmit={handleBook} className="space-y-4">
              <Field label="Call title or client">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Company or contact name"
                  className={`${inputClass} w-full`}
                />
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Date">
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => {
                      setFormDate(e.target.value);
                      if (e.target.value) setSelectedDate(e.target.value);
                    }}
                    className={`${inputClass} w-full`}
                  />
                </Field>
                <Field label="Start time">
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className={`${inputClass} w-full`}
                  />
                </Field>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted">Duration</div>
                <Segmented
                  label="Duration"
                  options={DURATIONS.map((m) => ({ value: String(m), label: `${m} min` }))}
                  value={String(duration)}
                  onChange={(v) => setDuration(Number(v))}
                />
              </div>

              <Field label="Call type">
                <select
                  value={callType}
                  onChange={(e) => setCallType(e.target.value as CallType)}
                  className={`${inputClass} w-full`}
                >
                  {CALL_TYPES.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </Field>

              <Field label="Client email (optional, sends the invite)">
                <input
                  type="email"
                  value={attendeeEmail}
                  onChange={(e) => setAttendeeEmail(e.target.value)}
                  placeholder="name@company.co.uk"
                  className={`${inputClass} w-full`}
                />
              </Field>

              <Button type="submit" variant="primary" disabled={booking} className="w-full">
                {booking ? "Booking..." : "Book call with Meet link"}
              </Button>
            </form>
          </Panel>
        </div>
      </div>

      <Toast message={toast?.text ?? null} tone={toast?.tone} />
    </div>
  );
}
