"use client";

import React, { useEffect, useRef, useState } from "react";
import { Copy, ExternalLink, MessageCircle, Phone, X } from "lucide-react";
import { LeadRecord } from "@/lib/demo-data";
import {
  CALL_OUTCOMES,
  CallOutcome,
  dateInputValue,
  known,
  leadStatus,
  showsMoney,
  whatsappUrl,
} from "@/lib/leads";
import { useCrm } from "@/components/CrmProvider";
import { Button, buttonClass, inputClass, Status } from "@/components/ui";
import { Booking, BookingForm } from "@/components/BookingForm";

interface LeadDrawerProps {
  lead: LeadRecord | null;
  onClose: () => void;
  onUpdateLead: (updated: LeadRecord, note?: string) => void;
  onNotify: (msg: string) => void;
  /** Called once a call outcome has been saved. */
  onOutcomeLogged?: (leadId: string) => void;
  /**
   * Present when the lead was opened from a list or a call queue: shows "N of M"
   * with Previous and Skip (go to the next lead without logging anything).
   */
  queue?: { position: number; total: number; onSkip: () => void; onPrev?: () => void; label?: string };
  /** Open with the booking form showing. */
  startBooking?: boolean;
}

interface ActivityRow {
  id: string;
  type: string;
  outcome: string | null;
  notes: string | null;
  occurredAt: string;
}


const PHONE_TYPE: Record<LeadRecord["phoneType"], string> = {
  MOBILE_WHATSAPP: "Mobile",
  LANDLINE: "Landline",
  FREEPHONE: "Freephone",
  UNKNOWN: "",
};

const TYPE_LABEL: Record<string, string> = {
  COLD_CALL: "Call",
  NOTE: "Note",
  STAGE_CHANGE: "Stage change",
  WHATSAPP: "WhatsApp",
  EMAIL: "Email",
  MEETING: "Meeting",
};

function normalizeUrl(raw: string): string {
  const url = raw.trim();
  if (!url) return "";
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

/** Notes can carry a Meet link; show it as one. */
function withLinks(text: string) {
  return text.split(/(https:\/\/meet\.google\.com\/[a-z0-9-]+)/i).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="font-medium text-accent underline">
        Join Meet
      </a>
    ) : (
      part
    )
  );
}

/**
 * The five call results. Callback asks for a date first (tomorrow by default);
 * Booked hands over to the booking form.
 */
export function OutcomeButtons({
  onPick,
  onBook,
  busy,
  openCallbackSignal = 0,
}: {
  onPick: (outcome: CallOutcome, callbackDate?: string) => void;
  onBook: () => void;
  busy: boolean;
  /** Bump this number to open the callback date picker (keyboard shortcut). */
  openCallbackSignal?: number;
}) {
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState(() => dateInputValue(1));

  useEffect(() => {
    if (openCallbackSignal) setPicking(true);
  }, [openCallbackSignal]);

  return (
    <div className="space-y-2">
      <div role="group" aria-label="Call outcome" className="flex flex-wrap gap-1.5 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2 max-sm:[&>:last-child:nth-child(odd)]:col-span-2">
        {CALL_OUTCOMES.map((o) => (
          <Button
            key={o.value}
            size="sm"
            variant={o.value === "LOST" ? "danger" : "secondary"}
            disabled={busy}
            aria-expanded={o.value === "CALLBACK" ? picking : undefined}
            onClick={() => {
              if (o.value === "CALLBACK") setPicking((v) => !v);
              else if (o.value === "BOOKED") onBook();
              else onPick(o.value);
            }}
          >
            {o.label}
          </Button>
        ))}
      </div>
      {picking && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onPick("CALLBACK", date);
          }}
        >
          <input
            type="date"
            required
            autoFocus
            min={dateInputValue()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Callback date"
            className={`${inputClass} w-40 max-sm:flex-1`}
          />
          <Button type="submit" size="sm" variant="primary" disabled={busy}>
            Save callback
          </Button>
          <div className="flex w-full flex-wrap gap-1.5">
            {[
              ["Tomorrow", 1],
              ["In 3 days", 3],
              ["Next week", 7],
              ["In 2 weeks", 14],
            ].map(([label, days]) => (
              <button
                key={label}
                type="button"
                disabled={busy}
                onClick={() => onPick("CALLBACK", dateInputValue(days as number))}
                className="rounded-md border border-line px-2 py-1 text-xs text-muted hover:border-line-strong hover:text-ink max-sm:px-3 max-sm:py-2.5"
              >
                {label}
              </button>
            ))}
          </div>
        </form>
      )}
    </div>
  );
}

/**
 * Outer wrapper keys the inner drawer by lead id, so per-lead state
 * (notes, price draft) can never leak from one lead to the next.
 */
export function LeadDrawer(props: LeadDrawerProps) {
  if (!props.lead) return null;
  return <DrawerBody key={props.lead.id} {...props} lead={props.lead} />;
}

function DrawerBody({
  lead,
  onClose,
  onUpdateLead,
  onNotify,
  onOutcomeLogged,
  queue,
  startBooking,
}: LeadDrawerProps & { lead: LeadRecord }) {
  const { updateLead, logCallOutcome, services } = useCrm();
  const [noteInput, setNoteInput] = useState("");
  const [callbackSignal, setCallbackSignal] = useState(0);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [booking, setBooking] = useState(Boolean(startBooking));
  const [bookingBusy, setBookingBusy] = useState(false);
  const [activity, setActivity] = useState<ActivityRow[] | null>(null);
  const [activityError, setActivityError] = useState(false);
  const [reload, setReload] = useState(0);
  // Price is edited as text and committed on blur/Enter, so typing never
  // fires a network PATCH per keystroke.
  const [mrrDraft, setMrrDraft] = useState(lead.customMrr ? String(lead.customMrr) : "");
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const queueRef = useRef(queue);
  queueRef.current = queue;

  // A reverted save or a background refresh must show in the field too.
  useEffect(() => {
    setMrrDraft(lead.customMrr ? String(lead.customMrr) : "");
  }, [lead.customMrr]);

  // Mount-only: focus the close button, lock page scroll, close on Escape.
  // (Uses a ref for onClose so parent re-renders never steal focus.)
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Keyboard: 1 No answer, 2 Gatekeeper, 3 Callback, 4 Book, 5 Not interested, S skip, [ previous.
  // Ignored while typing and while a save is running.
  const shortcutRef = useRef<(key: string) => void>(() => {});
  shortcutRef.current = (key) => {
    if (saving || bookingBusy || lead.stage === "CLOSED_WON") return;
    if (key === "1") void logOutcome("NO_ANSWER");
    else if (key === "2") void logOutcome("GATEKEEPER");
    else if (key === "3") setCallbackSignal((n) => n + 1);
    else if (key === "4") setBooking(true);
    else if (key === "5") void logOutcome("LOST");
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (["1", "2", "3", "4", "5"].includes(e.key)) shortcutRef.current(e.key);
      else if (e.key === "s" || e.key === "S") queueRef.current?.onSkip();
      else if (e.key === "[") queueRef.current?.onPrev?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setActivityError(false);
    fetch(`/api/crm/leads/activity?companyId=${encodeURIComponent(lead.id)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error("load failed");
        return res.json();
      })
      .then((data) => setActivity(data.activities ?? []))
      .catch(() => {
        if (!controller.signal.aborted) setActivityError(true);
      });
    return () => controller.abort();
  }, [lead.id, reload]);

  const commitMrr = () => {
    const parsed = Math.max(0, Number(mrrDraft));
    const next = Number.isFinite(parsed) ? parsed : 0;
    setMrrDraft(next ? String(next) : "");
    if (next !== lead.customMrr) {
      onUpdateLead({ ...lead, customMrr: next });
    }
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = noteInput.trim();
    if (!text || saving) return;
    setSaving(true);
    const ok = await updateLead(lead, text);
    setSaving(false);
    if (!ok) return; // keep the text so it can be retried
    setNoteInput("");
    setReload((n) => n + 1);
    onNotify("Note saved");
  };

  const logOutcome = async (outcome: CallOutcome, callbackDate?: string, booked?: Booking) => {
    if (saving) return false;
    setSaving(true);
    const ok = await logCallOutcome(lead, outcome, {
      callbackDate,
      note: [noteInput.trim(), booked?.note].filter(Boolean).join("\n") || undefined,
      sheetDate: booked?.sheetDate,
      onSheet: onNotify,
    });
    setSaving(false);
    if (!ok) return false;
    setNoteInput("");
    setBooking(false);
    setReload((n) => n + 1);
    onOutcomeLogged?.(lead.id);
    return true;
  };

  const phone = known(lead.phone);
  const website = normalizeUrl(lead.website);
  const serviceOptions = services.filter((sv) => sv.isActive).map((sv) => ({ value: sv.name, label: sv.name }));
  const serviceKnown = serviceOptions.some((o) => o.value === lead.servicePitch);
  const status = leadStatus(lead);
  const subtitle = [
    known(lead.ownerName),
    lead.areaCity !== lead.sheetTab && lead.areaCity,
    lead.sheetRow < 3 ? lead.sheetTab : `${lead.sheetTab} row ${lead.sheetRow}`,
  ]
    .filter(Boolean)
    .join(" · ");
  const hooks = [
    { label: "Keyword", value: lead.keyword },
    { label: "Competitor", value: lead.competitorName },
  ].filter((h) => h.value);

  return (
    <div
      className="fixed inset-0 z-50 !mt-0 flex justify-end bg-ink/30"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Lead details: ${lead.companyName}`}
    >
      <div className="flex h-[100dvh] w-full max-w-lg flex-col border-l border-line bg-surface shadow-pop sm:h-full">
        <header className="border-b border-line px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="break-words text-base font-semibold">{lead.companyName}</h2>
              <p className="mt-0.5 text-xs text-muted">{subtitle}</p>
              <div className="mt-1.5">
                <Status tone={status.tone}>{status.label}</Status>
              </div>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close lead drawer"
              className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink max-sm:h-10 max-sm:w-10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {queue && (
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
              <span className="tabular">
                {queue.label ?? "Call queue"}: {queue.position} of {queue.total}
              </span>
              <span className="flex gap-1">
                {queue.onPrev && (
                  <Button size="sm" variant="ghost" onClick={queue.onPrev} disabled={saving || bookingBusy || queue.position <= 1}>
                    Previous
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={queue.onSkip} disabled={saving || bookingBusy}>
                  Skip
                </Button>
              </span>
            </div>
          )}
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-5">
          <section className="flex flex-wrap items-center justify-between gap-3">
            <div className="max-sm:w-full">
              <div className="tabular text-base font-semibold">{phone || "No phone number"}</div>
              {phone && PHONE_TYPE[lead.phoneType] && (
                <div className="text-xs text-muted">{PHONE_TYPE[lead.phoneType]}</div>
              )}
            </div>
            <div className="flex gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-3">
              {website && (
                <a href={website} target="_blank" rel="noreferrer noopener" className={buttonClass()}>
                  <ExternalLink className="h-3.5 w-3.5" />
                  Website
                </a>
              )}
              {phone && (
                <Button
                  aria-label="Copy phone number"
                  onClick={() => {
                    void navigator.clipboard?.writeText(phone).then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    });
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copied ? "Copied" : "Copy"}
                </Button>
              )}
              {phone && whatsappUrl(phone) && lead.phoneType !== "LANDLINE" && (
                <a href={whatsappUrl(phone)} target="_blank" rel="noreferrer noopener" className={buttonClass()}>
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              )}
              {phone && (
                <a href={`tel:${phone.replace(/\s+/g, "")}`} className={`${buttonClass("primary")} max-sm:order-first max-sm:col-span-3 max-sm:!h-12 max-sm:text-base`}>
                  <Phone className="h-3.5 w-3.5 max-sm:h-4 max-sm:w-4" />
                  Call
                </a>
              )}
            </div>
          </section>

          {hooks.length > 0 && (
            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-line p-4">
              {hooks.map((h) => (
                <div key={h.label} className="min-w-0">
                  <dt className="text-xs text-muted">{h.label}</dt>
                  <dd className="break-words text-sm">{h.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <section className="space-y-2">
            <h3 className="text-base font-semibold">Log call</h3>
            <form onSubmit={addNote} className="flex gap-2">
              <input
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Note (saved with the outcome)"
                aria-label="Log call note"
                className={`${inputClass} flex-1`}
              />
              <Button type="submit" disabled={saving || !noteInput.trim()}>
                Add note
              </Button>
            </form>
            {lead.stage === "CLOSED_WON" ? (
              <p className="text-xs text-muted">Call outcomes are off for won clients.</p>
            ) : (
              <>
                <OutcomeButtons
                  onPick={(outcome, date) => void logOutcome(outcome, date)}
                  onBook={() => setBooking(true)}
                  busy={saving || bookingBusy}
                  openCallbackSignal={callbackSignal}
                />
                <p className="hidden text-xs text-faint md:block">Keys: 1 No answer, 2 Gatekeeper, 3 Callback, 4 Book, 5 Not interested, S skip</p>
                {booking && (
                  <BookingForm
                    lead={lead}
                    onSave={(b) => logOutcome("BOOKED", undefined, b)}
                    onCancel={() => setBooking(false)}
                    onBusy={setBookingBusy}
                  />
                )}
              </>
            )}
          </section>

          <section className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label htmlFor="drawer-service" className="text-xs text-muted">
                Service
              </label>
              <select
                id="drawer-service"
                value={lead.servicePitch}
                onChange={(e) => onUpdateLead({ ...lead, servicePitch: e.target.value })}
                className={`${inputClass} mt-1 w-full`}
              >
                {!serviceKnown && <option value={lead.servicePitch}>{lead.servicePitch}</option>}
                {serviceOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="drawer-mrr" className="text-xs text-muted">
                {showsMoney(lead.stage) ? "Monthly price (£)" : "Draft monthly price (£)"}
              </label>
              <input
                id="drawer-mrr"
                type="number"
                min={0}
                inputMode="decimal"
                value={mrrDraft}
                onChange={(e) => setMrrDraft(e.target.value)}
                placeholder="Not quoted yet"
                onBlur={commitMrr}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitMrr();
                  }
                }}
                className={`${inputClass} tabular mt-1 w-full`}
              />
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-semibold">Activity</h3>
            {activityError && (
              <div role="alert" className="flex items-center gap-2 text-sm text-danger">
                Could not load activity.
                <Button size="sm" onClick={() => setReload((n) => n + 1)}>
                  Retry
                </Button>
              </div>
            )}
            {!activity && !activityError && <p className="text-sm text-muted">Loading activity</p>}
            {activity?.length === 0 && <p className="text-sm text-muted">No activity yet.</p>}
            {activity && activity.length > 0 && (
              <ul className="divide-y divide-line">
                {activity.map((a) => (
                  <li key={a.id} className="py-2.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-medium">
                        {CALL_OUTCOMES.find((o) => o.value === a.outcome)?.label ??
                          TYPE_LABEL[a.type] ??
                          a.type}
                      </span>
                      <time dateTime={a.occurredAt} className="tabular shrink-0 text-xs text-faint">
                        {new Date(a.occurredAt).toLocaleString("en-GB", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                    </div>
                    {a.notes && <p className="mt-0.5 whitespace-pre-line break-words text-sm text-muted">{withLinks(a.notes)}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
