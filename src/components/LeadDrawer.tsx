"use client";

import React, { useState } from "react";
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
  onUpdateLead: (updated: LeadRecord) => void;
  onNotify: (msg: string) => void;
}

export function LeadDrawer({
  lead,
  onClose,
  onUpdateLead,
  onNotify,
}: LeadDrawerProps) {
  const [noteInput, setNoteInput] = useState("");
  const [notes, setNotes] = useState<{ id: string; text: string; time: string }[]>([
    {
      id: "n1",
      text: "Pulled from Google Sheet — ready for Local SEO/AEO/GEO cold call.",
      time: "Today",
    },
  ]);

  if (!lead) return null;

  const addNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setNotes((prev) => [
      {
        id: `n-${Date.now()}`,
        text: noteInput.trim(),
        time: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      },
      ...prev,
    ]);
    setNoteInput("");
    onNotify("Activity logged to timeline");
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-[#090D1C] border-l border-[#3B6EFF]/25 h-full overflow-y-auto p-6 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#3B6EFF]/15">
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#162447] text-[#60A5FA] text-[10px] font-semibold uppercase tracking-wider">
              {lead.sheetTab} · Row {lead.sheetRow}
            </span>
            <h2 className="text-xl font-semibold text-white mt-2">
              {lead.companyName}
            </h2>
            <p className="text-xs text-[#8E9BB8] mt-0.5">
              {lead.ownerName} · {lead.areaCity}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close lead drawer"
            className="w-8 h-8 rounded-full bg-[#141D36] text-[#A1AEC9] hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-3 gap-2.5">
          {lead.phone && lead.phone !== "Not listed" ? (
            <a
              href={`tel:${lead.phone.replace(/\s+/g, "")}`}
              className="px-3 py-2.5 rounded-xl bg-[#3B6EFF] text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#2E5CE6]"
            >
              <Phone className="w-3.5 h-3.5" />
              Call Now
            </a>
          ) : (
            <span className="px-3 py-2.5 rounded-xl bg-[#141D36]/50 text-[#52525B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-not-allowed">
              <Phone className="w-3.5 h-3.5" />
              No Phone
            </span>
          )}
          {lead.website ? (
            <a
              href={lead.website}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2.5 rounded-xl bg-[#0E1426] border border-[#3B6EFF]/25 text-[#D4DCF0] text-xs font-medium flex items-center justify-center gap-1.5 hover:border-[#3B6EFF]"
            >
              <Globe className="w-3.5 h-3.5 text-[#60A5FA]" />
              Website
            </a>
          ) : (
            <span className="px-3 py-2.5 rounded-xl bg-[#0E1426]/50 border border-[#3B6EFF]/10 text-[#52525B] text-xs font-medium flex items-center justify-center gap-1.5 cursor-not-allowed">
              <Globe className="w-3.5 h-3.5" />
              No Website
            </span>
          )}
          <button
            onClick={() => {
              onUpdateLead({
                ...lead,
                stage: "CALL_BOOKED",
                statusLabel: "booked",
              });
              onNotify("Marked Call Booked — open Calendar to send Meet");
            }}
            className="px-3 py-2.5 rounded-xl bg-white text-[#0B1021] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#E2E8F0]"
          >
            <Calendar className="w-3.5 h-3.5" />
            Book Call
          </button>
        </div>

        {/* Competitor & Keyword Hook Card */}
        <div className="bento-card p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#60A5FA]">
            <Target className="w-3.5 h-3.5" />
            Cold-Call Hook & Competitor Gap
          </div>
          <div className="text-xs text-[#D4DCF0] space-y-1">
            <div>
              <span className="text-[#7C88A6]">Target Keyword:</span>{" "}
              <strong className="text-white">{lead.keyword || "Local AC repair"}</strong>
            </div>
            <div>
              <span className="text-[#7C88A6]">Top Competitor:</span>{" "}
              <strong className="text-[#F08A6C]">
                {lead.competitorName || "Local Top-3 Firm"}
              </strong>
            </div>
            <div>
              <span className="text-[#7C88A6]">Phone:</span>{" "}
              <span className="font-mono-num text-white">{lead.phone}</span>{" "}
              <span className="text-[10px] text-[#6EE7A0]">({lead.phoneType})</span>
            </div>
          </div>
        </div>

        {/* Custom Service & Pricing Editor */}
        <div className="bento-card p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <DollarSign className="w-3.5 h-3.5 text-[#6EE7A0]" />
            Custom Service & Pricing
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-[#7C88A6]">Service</label>
              <select
                value={lead.servicePitch}
                onChange={(e) =>
                  onUpdateLead({ ...lead, servicePitch: e.target.value })
                }
                className="mt-1 w-full bg-[#060813] border border-[#3B6EFF]/25 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="Local SEO, AEO & GEO">Local SEO, AEO & GEO</option>
                <option value="AI Receptionist Upsell">
                  AI Automation — AI Receptionist
                </option>
                <option value="SEO + AI Bundle">SEO + AI Receptionist</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[#7C88A6]">
                Custom Monthly (£/mo)
              </label>
              <input
                type="number"
                value={lead.customMrr}
                onChange={(e) =>
                  onUpdateLead({
                    ...lead,
                    customMrr: Number(e.target.value) || 0,
                  })
                }
                className="mt-1 w-full bg-[#060813] border border-[#3B6EFF]/25 rounded-xl px-3 py-2 text-xs text-white font-mono-num"
              />
            </div>
          </div>
        </div>

        {/* Unified Activity Timeline */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-white">
            Activity Timeline
          </div>
          <form onSubmit={addNote} className="flex gap-2">
            <input
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Log call note, objection, or callback..."
              className="flex-1 bg-[#0E1426] border border-[#3B6EFF]/25 rounded-xl px-3 py-2 text-xs text-white placeholder-[#7C88A6] focus:outline-none focus:border-[#3B6EFF]"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-xl bg-[#3B6EFF] text-white text-xs font-medium flex items-center gap-1"
            >
              <Send className="w-3 h-3" />
              Log
            </button>
          </form>

          <div className="space-y-2">
            {notes.map((n) => (
              <div
                key={n.id}
                className="p-3 rounded-xl bg-[#0E1426] border border-[#3B6EFF]/15 text-xs"
              >
                <div className="text-[#D4DCF0]">{n.text}</div>
                <div className="text-[10px] text-[#7C88A6] mt-1">{n.time}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
