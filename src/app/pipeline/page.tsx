"use client";

import React, { useMemo } from "react";
import { LeadRecord } from "@/lib/demo-data";
import { useCrm } from "@/components/CrmProvider";
import { ArrowRight } from "lucide-react";

type BoardStage = Exclude<LeadRecord["stage"], "CONNECTED" | "CLOSED_LOST">;

const STAGES: { key: BoardStage; label: string; accent: string }[] = [
  { key: "SHEET_LEAD", label: "1. Sheet Lead", accent: "bg-muted" },
  { key: "ATTEMPTING", label: "2. Callback / Trying", accent: "bg-warn-bar" },
  { key: "CALL_BOOKED", label: "3. Call Booked", accent: "bg-accent" },
  { key: "PROPOSAL", label: "4. Proposal Sent", accent: "bg-accent-hover" },
  { key: "CLOSED_WON", label: "5. Won → Onboarding", accent: "bg-ok" },
];

// "CONNECTED" is a real DB stage with no column of its own: it sits with
// the callback/trying column so those deals never silently disappear.
function boardStage(stage: LeadRecord["stage"]): BoardStage | null {
  if (stage === "CONNECTED") return "ATTEMPTING";
  if (stage === "CLOSED_LOST") return null;
  return stage;
}

export default function PipelinePage() {
  const { leads: deals, updateLead } = useCrm();

  const { byStage, lostCount } = useMemo(() => {
    const map = new Map<BoardStage, LeadRecord[]>();
    STAGES.forEach((s) => map.set(s.key, []));
    let lost = 0;
    for (const d of deals) {
      const key = boardStage(d.stage);
      if (!key) {
        lost++;
        continue;
      }
      map.get(key)?.push(d);
    }
    return { byStage: map, lostCount: lost };
  }, [deals]);

  const moveNext = (deal: LeadRecord) => {
    const current = boardStage(deal.stage);
    const idx = STAGES.findIndex((s) => s.key === current);
    if (idx === -1 || idx >= STAGES.length - 1) return;
    const nextStage = STAGES[idx + 1].key;
    const nextStatus: LeadRecord["statusLabel"] =
      nextStage === "CALL_BOOKED"
        ? "booked"
        : nextStage === "CLOSED_WON"
          ? "onboarding"
          : "callback";
    void updateLead(
      { ...deal, stage: nextStage, statusLabel: nextStatus },
      `Moved stage to ${STAGES[idx + 1].label}`
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
          Sales Pipeline (Kanban)
        </h1>
        <p className="text-xs text-muted mt-1">
          Custom-priced deals from Google Sheets cold calls through Client Onboarding.
          {lostCount > 0 && ` ${lostCount} closed-lost deal${lostCount === 1 ? "" : "s"} hidden.`}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        {STAGES.map((stage) => {
          const items = byStage.get(stage.key) ?? [];
          const stageMrr = items.reduce((s, d) => s + d.customMrr, 0);

          return (
            <div key={stage.key} className="bento-card overflow-hidden flex flex-col min-w-0">
              <div className={`h-1.5 w-full ${stage.accent}`} />
              <div className="p-3.5 min-h-[48px] border-b border-line flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink whitespace-nowrap truncate">
                  {stage.label}
                </span>
                <span className="font-mono-num text-[11px] text-accent whitespace-nowrap">
                  £{stageMrr.toLocaleString()}
                </span>
              </div>

              <div className="p-3 space-y-2.5 flex-1">
                {items.length === 0 && (
                  <div className="text-[11px] text-muted text-center py-4">No deals</div>
                )}
                {items.map((deal) => (
                  <div
                    key={deal.id}
                    className="p-3 rounded-xl bg-subtle border border-line space-y-2"
                  >
                    <div className="text-xs font-semibold text-ink break-words">
                      {deal.companyName}
                    </div>
                    <div className="text-[11px] text-muted">{deal.servicePitch}</div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono-num text-[11px] text-ok">
                        £{deal.customMrr.toLocaleString()}/mo
                      </span>
                      {stage.key !== "CLOSED_WON" && (
                        <button
                          onClick={() => moveNext(deal)}
                          className="p-1 rounded-md bg-surface border border-line text-accent hover:bg-accent hover:text-white transition"
                          title="Advance stage"
                          aria-label={`Advance ${deal.companyName} to next stage`}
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
