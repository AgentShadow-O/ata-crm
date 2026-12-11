"use client";

import React from "react";
import { LeadRecord } from "@/lib/demo-data";
import { useCrm } from "@/components/CrmProvider";
import { ArrowRight } from "lucide-react";

const STAGES: { key: LeadRecord["stage"]; label: string; accent: string }[] = [
  { key: "SHEET_LEAD", label: "1. Sheet Lead", accent: "bg-[#3B6EFF]" },
  { key: "ATTEMPTING", label: "2. Callback / Trying", accent: "bg-[#F08A6C]" },
  { key: "CALL_BOOKED", label: "3. Call Booked", accent: "bg-[#FCD97B]" },
  { key: "PROPOSAL", label: "4. Proposal Sent", accent: "bg-[#60A5FA]" },
  { key: "CLOSED_WON", label: "5. Won → Onboarding", accent: "bg-[#6EE7A0]" },
];

export default function PipelinePage() {
  const { leads: deals, updateLead } = useCrm();

  const moveNext = (deal: LeadRecord) => {
    const idx = STAGES.findIndex((s) => s.key === deal.stage);
    if (idx === -1 || idx >= STAGES.length - 1) return;
    const nextStage = STAGES[idx + 1].key;
    const nextStatus: LeadRecord["statusLabel"] =
      nextStage === "CALL_BOOKED"
        ? "booked"
        : nextStage === "CLOSED_WON"
          ? "onboarding"
          : "callback";
    updateLead(
      { ...deal, stage: nextStage, statusLabel: nextStatus },
      `Moved stage to ${STAGES[idx + 1].label}`
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          Sales Pipeline (Kanban)
        </h1>
        <p className="text-xs text-[#8E9BB8] mt-1">
          Custom-priced deals from Google Sheets cold calls through Client Onboarding.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        {STAGES.map((stage) => {
          const items = deals.filter((d) => d.stage === stage.key);
          const stageMrr = items.reduce((s, d) => s + d.customMrr, 0);

          return (
            <div key={stage.key} className="bento-card overflow-hidden flex flex-col">
              <div className={`h-1.5 w-full ${stage.accent}`} />
              <div className="p-3.5 min-h-[48px] border-b border-[#3B6EFF]/15 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white whitespace-nowrap truncate">
                  {stage.label}
                </span>
                <span className="font-mono-num text-[11px] text-[#60A5FA] whitespace-nowrap">
                  £{stageMrr.toLocaleString()}
                </span>
              </div>

              <div className="p-3 space-y-2.5 flex-1">
                {items.map((deal) => (
                  <div
                    key={deal.id}
                    className="p-3 rounded-xl bg-[#090D1C] border border-[#3B6EFF]/20 space-y-2"
                  >
                    <div className="text-xs font-semibold text-white">
                      {deal.companyName}
                    </div>
                    <div className="text-[11px] text-[#8E9BB8]">
                      {deal.servicePitch}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono-num text-[11px] text-[#6EE7A0]">
                        £{deal.customMrr.toLocaleString()}/mo
                      </span>
                      {stage.key !== "CLOSED_WON" && (
                        <button
                          onClick={() => moveNext(deal)}
                          className="p-1 rounded-md bg-[#141D36] text-[#60A5FA] hover:bg-[#3B6EFF] hover:text-white transition"
                          title="Advance stage"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
