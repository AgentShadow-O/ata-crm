"use client";

import React, { useEffect, useState } from "react";
import { TODAY_CALENDAR_CALLS } from "@/lib/demo-data";
import { Calendar as CalIcon, Video, Plus, RefreshCw } from "lucide-react";

interface CalEventItem {
  id: string;
  title: string;
  startAt: string;
  meetLink: string;
  description: string;
}

export default function CalendarPage() {
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<CalEventItem[]>(
    TODAY_CALENDAR_CALLS.map((c) => ({
      id: c.id,
      title: c.title,
      startAt: c.time,
      meetLink: c.meetLink,
      description: c.companyName,
    }))
  );
  const [title, setTitle] = useState("");
  const [dateTime, setDateTime] = useState("");
  const [attendeeEmail, setAttendeeEmail] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const loadCalendar = async () => {
    try {
      const res = await fetch("/api/calendar/events");
      const data = await res.json();
      if (data.connected) {
        setConnected(true);
        if (data.events?.length) setEvents(data.events);
      }
    } catch {
      // Keep fallback
    }
  };

  useEffect(() => {
    loadCalendar();
  }, []);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const start = dateTime ? new Date(dateTime) : new Date(Date.now() + 3600000);
    const end = new Date(start.getTime() + 30 * 60000);

    try {
      const res = await fetch("/api/calendar/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: title.trim(),
          startIso: start.toISOString(),
          endIso: end.toISOString(),
          attendeeEmail: attendeeEmail || undefined,
          description: "Booked via ATA Consulting CRM",
        }),
      });
      const data = await res.json();
      if (res.ok && data.event) {
        notify("Booked on Google Calendar with Meet link!");
        loadCalendar();
        setTitle("");
        setAttendeeEmail("");
        return;
      }
      notify(data.error || "Saved locally (connect Google in Settings for live sync)");
    } catch {
      notify("Saved locally");
    }

    setEvents((prev) => [
      ...prev,
      {
        id: `cal-${Date.now()}`,
        title: title.trim(),
        startAt: start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        meetLink: "https://meet.google.com/new",
        description: "ATA Consulting Call",
      },
    ]);
    setTitle("");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Google Calendar — My Day
          </h1>
          <p className="text-xs text-[#8E9BB8] mt-1">
            {connected
              ? "Live two-way sync active with your Google Calendar."
              : "Showing sample calls — connect Google in Settings for live Calendar sync."}
          </p>
        </div>
        <button
          onClick={loadCalendar}
          className="px-3.5 py-2 rounded-xl bg-[#0E1426] border border-[#3B6EFF]/25 text-xs text-[#60A5FA] flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Calendar
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bento-card p-5 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-[#3B6EFF]/15">
            <span className="text-sm font-semibold text-white">
              Scheduled Calls
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#162447] text-[#60A5FA] text-[10px] font-semibold">
              {events.length} Events
            </span>
          </div>

          {events.map((c) => (
            <div
              key={c.id}
              className="p-4 rounded-2xl bg-[#090D1C] border border-[#3B6EFF]/20 flex items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <span className="font-mono-num text-xs font-semibold text-[#60A5FA]">
                  {c.startAt}
                </span>
                <div className="text-sm font-medium text-white">{c.title}</div>
                <div className="text-xs text-[#8E9BB8]">{c.description}</div>
              </div>
              {c.meetLink && (
                <a
                  href={c.meetLink}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 rounded-xl bg-[#3B6EFF] text-white text-xs font-medium flex items-center gap-1.5 hover:bg-[#2E5CE6] shrink-0"
                >
                  <Video className="w-3.5 h-3.5" />
                  Join Meet
                </a>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={handleBook}
          className="lg:col-span-5 bento-card p-5 space-y-4 h-fit"
        >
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
              placeholder="e.g. Discovery — Manchester HAVC Ltd"
              className="w-full bg-[#060813] border border-[#3B6EFF]/25 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#7C88A6] focus:outline-none focus:border-[#3B6EFF]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#A1AEC9]">Date & Time</label>
            <input
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="w-full bg-[#060813] border border-[#3B6EFF]/25 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#3B6EFF]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#A1AEC9]">
              Client Email (optional invite)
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
            className="w-full py-2.5 rounded-xl bg-white text-[#0B1021] text-xs font-semibold hover:bg-[#E2E8F0] flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Google Calendar Event
          </button>
        </form>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-white text-[#0B1021] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
