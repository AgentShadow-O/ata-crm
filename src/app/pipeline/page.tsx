"use client";

import React, { useMemo, useState } from "react";
import { LeadRecord } from "@/lib/demo-data";
import { useCrm } from "@/components/CrmProvider";
import { LeadDrawer } from "@/components/LeadDrawer";
import { ArrowLeft, ArrowRight, X } from "lucide-react";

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

  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ deal: LeadRecord; text: string } | null>(null);
  const [showLost, setShowLost] = useState(false);

  const { byStage, lost } = useMemo(() => {
    const map = new Map<BoardStage, LeadRecord[]>(STAGES.map((s) => [s.key, []]));
    const gone: LeadRecord[] = [];
    const q = query.trim().toLowerCase();
    for (const d of deals) {
      if (q && !d.companyName.toLowerCase().includes(q)) continue;
      const key = boardStage(d.stage);
      if (key) map.get(key)?.push(d);
      else gone.push(d);
    }
    return { byStage: map, lost: gone };
  }, [deals, query]);

  const move = (deal: LeadRecord, stage: LeadRecord["stage"]) => {
    if (deal.stage === stage || boardStage(deal.stage) === stage) return;
    const statusLabel: LeadRecord["statusLabel"] =
      stage === "CALL_BOOKED" ? "booked" : stage === "CLOSED_WON" ? "onboarding" : "callback";
    const label = STAGES.find((s) => s.key === stage)?.label ?? "Closed lost";
    setUndo({ deal, text: `${deal.companyName} moved to ${label}` });
    void updateLead({ ...deal, stage, statusLabel }, `Moved stage to ${label}`);
  };
  const step = (deal: LeadRecord, by: number) => {
    const next = STAGES[STAGES.findIndex((s) => s.key === boardStage(deal.stage)) + by];
    if (next) move(deal, next.key);
  };
  const iconBtn = "p-1 rounded-md bg-surface border border-line text-accent hover:bg-accent hover:text-white transition";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
          Sales Pipeline (Kanban)
        </h1>
        <p className="text-xs text-muted mt-1">
          Custom-priced deals from Google Sheets cold calls through Client Onboarding.
          Drag cards between stages or use the arrows. Click a name for details.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter deals" aria-label="Filter deals" className="bg-surface border border-line rounded-lg px-3 py-2" />
        <button className="underline text-muted" onClick={() => setShowLost(!showLost)}>Lost ({lost.length})</button>
        {undo && (
          <span role="status" className="ml-auto">
            {undo.text}{" "}
            <button className="underline text-accent" onClick={() => { void updateLead(undo.deal, "Undid stage move"); setUndo(null); }}>Undo</button>
          </span>
        )}
      </div>
      {showLost && lost.map((d) => (
        <div key={d.id} className="text-xs">{d.companyName} <button className="underline text-accent" onClick={() => move(d, "ATTEMPTING")}>Reopen</button></div>
      ))}

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        {STAGES.map((stage) => {
          const items = byStage.get(stage.key) ?? [];
          const stageMrr = items.reduce((s, d) => s + d.customMrr, 0);

          return (
            <div key={stage.key} className="bento-card overflow-hidden flex flex-col min-w-0"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { const d = deals.find((x) => x.id === e.dataTransfer.getData("text/plain")); if (d) move(d, stage.key); }}>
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
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", deal.id)}
                    className="p-3 rounded-xl bg-subtle border border-line space-y-2"
                  >
                    <button onClick={() => setOpenId(deal.id)} className="block text-left text-xs font-semibold text-ink break-words hover:underline">
                      {deal.companyName}
                    </button>
                    <div className="text-[11px] text-muted">{deal.servicePitch}</div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono-num text-[11px] text-ok">
                        £{deal.customMrr.toLocaleString()}/mo
                      </span>
                      <span className="flex gap-1">
                        {stage.key !== "SHEET_LEAD" && (
                          <button onClick={() => step(deal, -1)} className={iconBtn} title="Move back" aria-label={`Move ${deal.companyName} back`}><ArrowLeft className="w-3 h-3" /></button>
                        )}
                        {stage.key !== "CLOSED_WON" && (
                          <>
                            <button onClick={() => move(deal, "CLOSED_LOST")} className={iconBtn} title="Mark lost" aria-label={`Mark ${deal.companyName} lost`}><X className="w-3 h-3" /></button>
                            <button onClick={() => step(deal, 1)} className={iconBtn} title="Advance stage" aria-label={`Advance ${deal.companyName}`}><ArrowRight className="w-3 h-3" /></button>
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <LeadDrawer lead={deals.find((d) => d.id === openId) ?? null} onClose={() => setOpenId(null)}
        onUpdateLead={(u, note) => void updateLead(u, note)} onNotify={() => {}} />
    </div>
  );
}
