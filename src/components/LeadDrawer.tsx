"use client";

import React, { useEffect, useRef, useState } from "react";
import { LeadRecord } from "@/lib/demo-data";
import {
  X,
  Phone,
  Globe,
  Target,
  Calendar,
  Send,
  DollarSign,
} from "lucide-react";

interface LeadDrawerProps {
  lead: LeadRecord | null;
  onClose: () => void;
  onUpdateLead: (updated: LeadRecord, note?: string) => void;
  onNotify: (msg: string) => void;
}

const SERVICE_OPTIONS = [
  { value: "Local SEO, AEO & GEO", label: "Local SEO, AEO & GEO" },
  { value: "AI Receptionist Upsell", label: "AI Automation — AI Receptionist" },
  { value: "SEO + AI Bundle", label: "SEO + AI Receptionist" },
];

function normalizeUrl(raw: string): string {
  const url = raw.trim();
  if (!url) return "";
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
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
}: LeadDrawerProps & { lead: LeadRecord }) {
  const [noteInput, setNoteInput] = useState("");
  const [notes, setNotes] = useState<{ id: string; text: string; time: string }[]>([
    {
      id: "n1",
      text: "Pulled from Google Sheet — ready for Local SEO/AEO/GEO cold call.",
      time: "Today",
    },
  ]);
  // Price is edited as text and committed on blur/Enter, so typing never
  // fires a network PATCH per keystroke.
  const [mrrDraft, setMrrDraft] = useState(String(lead.customMrr));
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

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

  const commitMrr = () => {
    const parsed = Math.max(0, Number(mrrDraft));
    const next = Number.isFinite(parsed) ? parsed : 0;
    setMrrDraft(String(next));
    if (next !== lead.customMrr) {
      onUpdateLead({ ...lead, customMrr: next });
    }
  };

  const addNote = (e: React.FormEvent) => {
    e.preventDefault();
    const text = noteInput.trim();
    if (!text) return;
    setNotes((prev) => [
      {
        id: `n-${Date.now()}`,
        text,
        time: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      },
      ...prev,
    ]);
    setNoteInput("");
    // Persist the note to the activity log (not just local state).
    onUpdateLead(lead, text);
    onNotify("Activity logged to timeline");
  };

  const hasPhone = Boolean(lead.phone) && lead.phone !== "Not listed";
  const website = normalizeUrl(lead.website);
  const serviceKnown = SERVICE_OPTIONS.some((o) => o.value === lead.servicePitch);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/30"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Lead details: ${lead.companyName}`}
    >
      <div className="w-full max-w-lg bg-surface border-l border-line h-full overflow-y-auto p-6 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-line">
          <div className="min-w-0">
            <span className="px-2.5 py-0.5 rounded-full bg-accent-soft text-accent text-[10px] font-semibold uppercase tracking-wider">
              {lead.sheetTab} · Row {lead.sheetRow}
            </span>
            <h2 className="text-xl font-semibold text-ink mt-2 break-words">
              {lead.companyName}
            </h2>
            <p className="text-xs text-muted mt-0.5">
              {lead.ownerName} · {lead.areaCity}
            </p>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close lead drawer"
            className="w-8 h-8 shrink-0 rounded-full bg-subtle text-muted hover:text-ink flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-3 gap-2.5">
          {hasPhone ? (
            <a
              href={`tel:${lead.phone.replace(/\s+/g, "")}`}
              className="px-3 py-2.5 rounded-xl bg-accent text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-accent-hover"
            >
              <Phone className="w-3.5 h-3.5" />
              Call Now
            </a>
          ) : (
            <span className="px-3 py-2.5 rounded-xl bg-subtle text-muted text-xs font-semibold flex items-center justify-center gap-1.5 cursor-not-allowed">
              <Phone className="w-3.5 h-3.5" />
              No Phone
            </span>
          )}
          {website ? (
            <a
              href={website}
              target="_blank"
              rel="noreferrer noopener"
              className="px-3 py-2.5 rounded-xl bg-surface border border-line text-ink text-xs font-medium flex items-center justify-center gap-1.5 hover:border-accent"
            >
              <Globe className="w-3.5 h-3.5 text-accent" />
              Website
            </a>
          ) : (
            <span className="px-3 py-2.5 rounded-xl bg-subtle border border-line text-muted text-xs font-medium flex items-center justify-center gap-1.5 cursor-not-allowed">
              <Globe className="w-3.5 h-3.5" />
              No Website
            </span>
          )}
          <button
            onClick={() => {
              onUpdateLead(
                { ...lead, stage: "CALL_BOOKED", statusLabel: "booked" },
                "Marked Call Booked"
              );
              onNotify("Marked Call Booked — open Calendar to send Meet");
            }}
            className="px-3 py-2.5 rounded-xl bg-surface border border-accent text-accent text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-accent-soft"
          >
            <Calendar className="w-3.5 h-3.5" />
            Book Call
          </button>
        </div>

        {/* Competitor & Keyword Hook Card */}
        <div className="bento-card p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-accent">
            <Target className="w-3.5 h-3.5" />
            Cold-Call Hook & Competitor Gap
          </div>
          <div className="text-xs text-ink space-y-1">
            <div>
              <span className="text-muted">Target Keyword:</span>{" "}
              <strong className="text-ink">{lead.keyword || "Local AC repair"}</strong>
            </div>
            <div>
              <span className="text-muted">Top Competitor:</span>{" "}
              <strong className="text-danger">
                {lead.competitorName || "Local Top-3 Firm"}
              </strong>
            </div>
            <div>
              <span className="text-muted">Phone:</span>{" "}
              <span className="font-mono-num text-ink">{lead.phone}</span>{" "}
              <span className="text-[10px] text-ok">({lead.phoneType})</span>
            </div>
          </div>
        </div>

        {/* Custom Service & Pricing Editor */}
        <div className="bento-card p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink">
            <DollarSign className="w-3.5 h-3.5 text-ok" />
            Custom Service & Pricing
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="drawer-service" className="text-[11px] text-muted">
                Service
              </label>
              <select
                id="drawer-service"
                value={lead.servicePitch}
                onChange={(e) =>
                  onUpdateLead({ ...lead, servicePitch: e.target.value })
                }
                className="mt-1 w-full bg-surface border border-line rounded-xl px-3 py-2 text-xs text-ink"
              >
                {!serviceKnown && (
                  <option value={lead.servicePitch}>{lead.servicePitch}</option>
                )}
                {SERVICE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="drawer-mrr" className="text-[11px] text-muted">
                Custom Monthly (£/mo)
              </label>
              <input
                id="drawer-mrr"
                type="number"
                min={0}
                inputMode="decimal"
                value={mrrDraft}
                onChange={(e) => setMrrDraft(e.target.value)}
                onBlur={commitMrr}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitMrr();
                  }
                }}
                className="mt-1 w-full bg-surface border border-line rounded-xl px-3 py-2 text-xs text-ink font-mono-num focus:outline-none focus:border-accent"
              />
            </div>
          </div>
        </div>

        {/* Unified Activity Timeline */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-ink">Activity Timeline</div>
          <form onSubmit={addNote} className="flex gap-2">
            <input
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Log call note, objection, or callback..."
              aria-label="Log call note"
              className="flex-1 bg-surface border border-line rounded-xl px-3 py-2 text-xs text-ink focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-xl bg-accent text-white text-xs font-medium flex items-center gap-1 hover:bg-accent-hover"
            >
              <Send className="w-3 h-3" />
              Log
            </button>
          </form>

          <div className="space-y-2">
            {notes.map((n) => (
              <div
                key={n.id}
                className="p-3 rounded-xl bg-surface border border-line text-xs"
              >
                <div className="text-ink">{n.text}</div>
                <div className="text-[10px] text-muted mt-1">{n.time}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
