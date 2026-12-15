"use client";

import React, { useState } from "react";
import Link from "next/link";
import { LeadRecord } from "@/lib/demo-data";
import { dateInputValue, known } from "@/lib/leads";
import { useCrm } from "@/components/CrmProvider";
import { addDays, dayStartMs } from "@/lib/work-utils";
import { Button, inputClass } from "@/components/ui";

const DURATIONS = [15, 30, 45, 60];

export interface Booking {
  note: string;
  /** Meeting date as written to the sheet. Absent when no event was created. */
  sheetDate?: string;
}

/** Attendees can read the description, so keyword and competitor notes stay out of invites. */
function describe(lead: LeadRecord, invited: boolean): string {
  if (invited) return `Call between ATA Consulting and ${lead.companyName}.`;
  return [
    known(lead.ownerName) && `Contact: ${lead.ownerName}`,
    known(lead.phone) && `Phone: ${lead.phone}`,
    lead.website && `Website: ${lead.website}`,
    lead.keyword && `Keyword: ${lead.keyword}`,
    lead.competitorName && `Competitor: ${lead.competitorName}`,
    `Sheet: ${lead.sheetTab} row ${lead.sheetRow}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Events created but not yet saved to the CRM, so reopening the form can't book twice. */
const unsaved = new Map<string, Booking>();

/**
 * A UK clock time as an instant. Counted back from the next midnight, so it
 * stays right on the days the clocks change (they change before 2am).
 */
function ukMoment(date: string, time: string): Date {
  const [h, m] = time.split(":").map(Number);
  if (!date || Number.isNaN(h + m)) return new Date(NaN);
  return new Date(dayStartMs(addDays(date, 1), "Europe/London") - (24 * 60 - h * 60 - m) * 60_000);
}

const clock = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/**
 * Creates the calendar event first and only then saves the outcome. If the
 * save fails, the next submit reuses the event instead of creating another.
 */
export function BookingForm({
  lead,
  onSave,
  onCancel,
  onBusy,
}: {
  lead: LeadRecord;
  onSave: (booking: Booking) => Promise<boolean>;
  onCancel: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const { googleAuth, settings } = useCrm();
  const [date, setDate] = useState(() => dateInputValue(1));
  const [time, setTime] = useState(settings.bookingTime);
  const [duration, setDuration] = useState(settings.bookingDurationMin);
  const [email, setEmail] = useState("");
  const [created, setCreated] = useState<Booking | null>(() => unsaved.get(lead.id) ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [authFailed, setAuthFailed] = useState(false);

  const noCalendar = (googleAuth.loaded && !googleAuth.connected) || authFailed;
  // Prospects with UK numbers agree times in UK time, whatever the caller's clock says.
  const isUk = /^(\+44|0)/.test(lead.phone);
  const start = isUk ? ukMoment(date, time) : new Date(`${date}T${time}`);
  const yours = isUk && !Number.isNaN(start.getTime()) && clock(start) !== time ? clock(start) : "";

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      await work();
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };

  const createEvent = async (): Promise<Booking | null> => {
    if (Number.isNaN(start.getTime()) || start.getTime() < Date.now()) {
      setError("Pick a date and time in the future.");
      return null;
    }
    const invitee = email.trim();
    try {
      const res = await fetch("/api/calendar/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: `[Discovery] ${lead.companyName}`,
          description: describe(lead, Boolean(invitee)),
          startIso: start.toISOString(),
          endIso: new Date(start.getTime() + duration * 60_000).toISOString(),
          attendeeEmail: invitee || undefined,
          companyId: lead.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.event) {
        setAuthFailed(res.status === 401);
        setError(data.error || "The calendar event was not created.");
        return null;
      }
      const day = new Date(`${date}T12:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
      const meet = data.event.meetLink ? ` Meet: ${data.event.meetLink}` : "";
      return {
        note: `Booked for ${day}, ${time}${isUk ? " UK time" : ""}, ${duration} min.${meet}`,
        sheetDate: date.split("-").reverse().join("/"),
      };
    } catch {
      setError("Could not reach the calendar. Check Google Calendar before trying again.");
      return null;
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const booking = created ?? (await createEvent());
      if (!booking) return;
      setCreated(booking);
      unsaved.set(lead.id, booking);
      if (await onSave(booking)) {
        unsaved.delete(lead.id);
      } else {
        setError("The event is in your calendar, but the CRM did not save it. Save again; no second event is created.");
      }
    });
  };

  const skipCalendar = () =>
    void run(async () => {
      if (!(await onSave({ note: "Booked (no calendar event)." }))) setError("Not saved. Try again.");
    });

  return (
    <form onSubmit={submit} aria-label="Book call" className="space-y-3 rounded-lg border border-line-strong p-4">
      {noCalendar ? (
        <p className="text-sm text-muted">
          Google Calendar is not connected.{" "}
          <Link href="/settings" className="font-medium text-accent underline">
            Connect it
          </Link>{" "}
          to create the event and Meet link here.
        </p>
      ) : (
        <>
          <fieldset disabled={busy || Boolean(created)} className="space-y-3 disabled:opacity-60">
            <div className="grid grid-cols-3 gap-2">
              <label className="min-w-0 text-xs text-muted">
                Date
                <input type="date" required autoFocus min={dateInputValue()} value={date} onChange={(e) => setDate(e.target.value)} className={`${inputClass} mt-1 w-full`} />
              </label>
              <label className="min-w-0 text-xs text-muted">
                {isUk ? "UK time" : "Your time"}
                <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className={`${inputClass} mt-1 w-full`} />
              </label>
              <label className="min-w-0 text-xs text-muted">
                Length
                <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={`${inputClass} mt-1 w-full`}>
                  {DURATIONS.map((d) => (
                    <option key={d} value={d}>
                      {d} min
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {yours && <p className="tabular text-xs text-muted">That is {yours} your time.</p>}
            <label className="block text-xs text-muted">
              Their email (optional). Google sends them the invite.
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputClass} mt-1 w-full`} />
            </label>
          </fieldset>
        </>
      )}

      {created && !busy && (
        <p className="break-words text-sm">Already in your calendar, not yet saved here: {created.note}</p>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {!noCalendar && (
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? "Booking" : created ? "Save again" : "Book with Meet link"}
          </Button>
        )}
        {noCalendar && (
          <Button variant="primary" onClick={skipCalendar} disabled={busy}>
            Mark booked without an event
          </Button>
        )}
        {/* A calendar problem must never stop the booking being recorded in the CRM. */}
        {!noCalendar && error && !created && (
          <Button onClick={skipCalendar} disabled={busy}>
            Mark booked anyway (no event)
          </Button>
        )}
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
