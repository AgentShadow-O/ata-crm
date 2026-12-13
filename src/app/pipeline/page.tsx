"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { LeadRecord } from "@/lib/demo-data";
import { useCrm } from "@/components/CrmProvider";
import { LeadDrawer } from "@/components/LeadDrawer";
import { Button, EmptyState, PageHeader, Panel, Toast, inputClass, money } from "@/components/ui";

type BoardStage = Exclude<LeadRecord["stage"], "CONNECTED" | "CLOSED_LOST">;

// Sheet-synced leads carry a placeholder price, so only later stages show money.
const STAGES: { key: BoardStage; label: string; priced: boolean }[] = [
  { key: "SHEET_LEAD", label: "Sheet lead", priced: false },
  { key: "ATTEMPTING", label: "Callback", priced: false },
  { key: "CALL_BOOKED", label: "Call booked", priced: true },
  { key: "PROPOSAL", label: "Proposal sent", priced: true },
  { key: "CLOSED_WON", label: "Won", priced: true },
];

const PAGE_SIZE = 25;

// "CONNECTED" is a real DB stage with no column of its own: it sits with
// the callback/trying column so those deals never silently disappear.
function boardStage(stage: LeadRecord["stage"]): BoardStage | null {
  if (stage === "CONNECTED") return "ATTEMPTING";
  if (stage === "CLOSED_LOST") return null;
  return stage;
}

const iconBtn =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-ink";

export default function PipelinePage() {
  const { leads: deals, updateLead, leadsLoaded } = useCrm();

  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ deal: LeadRecord; text: string } | null>(null);
  const [showLost, setShowLost] = useState(false);
  const [limits, setLimits] = useState<Partial<Record<BoardStage, number>>>({});
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(t);
  }, [notice]);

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

  const open = STAGES.reduce((n, s) => n + (byStage.get(s.key)?.length ?? 0), 0);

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

  if (!leadsLoaded) {
    return (
      <div className="space-y-6">
        <PageHeader title="Pipeline" />
        <p role="status" className="text-sm text-muted">Loading</p>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Pipeline"
        meta={<span className="tabular">{open.toLocaleString("en-GB")} {open === 1 ? "deal" : "deals"}</span>}
        actions={
          <>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter deals"
              aria-label="Filter deals"
              className={`${inputClass} w-56`}
            />
            <Button aria-expanded={showLost} onClick={() => setShowLost(!showLost)}>
              Lost <span className="tabular text-muted">{lost.length}</span>
            </Button>
          </>
        }
      />

      {showLost && (
        <Panel title="Lost deals" flush>
          {lost.length === 0 ? (
            <EmptyState title="No lost deals" />
          ) : (
            <ul className="max-h-72 divide-y divide-line overflow-y-auto">
              {lost.map((d) => (
                <li key={d.id} className="flex h-12 items-center justify-between gap-3 px-5 hover:bg-subtle/60">
                  <button type="button" onClick={() => setOpenId(d.id)} className="min-w-0 truncate text-left text-sm hover:underline">
                    {d.companyName}
                  </button>
                  <Button size="sm" onClick={() => move(d, "ATTEMPTING")}>Reopen</Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <div className="flex gap-3 overflow-x-auto pb-2">
        {STAGES.map((stage) => {
          const items = byStage.get(stage.key) ?? [];
          const limit = limits[stage.key] ?? PAGE_SIZE;
          const hidden = items.length - limit;

          return (
            <section
              key={stage.key}
              aria-label={stage.label}
              className="flex min-w-[180px] flex-1 basis-0 flex-col rounded-lg border border-line bg-subtle"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const d = deals.find((x) => x.id === e.dataTransfer.getData("text/plain"));
                if (d) move(d, stage.key);
              }}
            >
              <header className="px-3 pb-2 pt-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="truncate text-sm font-semibold">{stage.label}</h2>
                  <span className="tabular text-xs text-muted">{items.length.toLocaleString("en-GB")}</span>
                </div>
                <div className="tabular h-4 text-xs text-muted">
                  {stage.priced && items.length > 0 && `${money(items.reduce((s, d) => s + d.customMrr, 0))}/mo`}
                </div>
              </header>

              <div className="flex-1 space-y-2 px-2 pb-2">
                {items.length === 0 && <p className="py-6 text-center text-xs text-faint">No deals</p>}
                {items.slice(0, limit).map((deal) => (
                  <article
                    key={deal.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", deal.id)}
                    className="cursor-grab rounded-md border border-line bg-surface px-3 pb-1.5 pt-2.5 hover:border-line-strong active:cursor-grabbing"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenId(deal.id)}
                      className="block max-w-full break-words text-left text-sm font-medium hover:underline"
                    >
                      {deal.companyName}
                    </button>
                    {stage.priced && (
                      <div className="mt-0.5 text-xs text-muted">
                        <div className="truncate" title={deal.servicePitch}>{deal.servicePitch}</div>
                        <div className="tabular text-ink">{money(deal.customMrr)}/mo</div>
                      </div>
                    )}
                    <div className="-mr-1.5 mt-1 flex justify-end gap-0.5">
                      {stage.key !== "SHEET_LEAD" && (
                        <button type="button" onClick={() => step(deal, -1)} className={iconBtn} title="Move back" aria-label={`Move ${deal.companyName} back`}>
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                      )}
                      {stage.key !== "CLOSED_WON" && (
                        <>
                          <button type="button" onClick={() => move(deal, "CLOSED_LOST")} className={iconBtn} title="Mark lost" aria-label={`Mark ${deal.companyName} lost`}>
                            <X className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => step(deal, 1)} className={iconBtn} title="Advance stage" aria-label={`Advance ${deal.companyName}`}>
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                ))}
                {hidden > 0 && (
                  <Button
                    size="sm"
                    className="tabular w-full"
                    onClick={() => setLimits((l) => ({ ...l, [stage.key]: limit + PAGE_SIZE }))}
                  >
                    Show more ({hidden.toLocaleString("en-GB")} hidden)
                  </Button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {undo && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-40 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-lg border border-line-strong bg-surface py-2 pl-4 pr-2 text-sm shadow-pop"
        >
          <span className="min-w-0 truncate">{undo.text}</span>
          <Button size="sm" onClick={() => { void updateLead(undo.deal, "Undid stage move"); setUndo(null); }}>
            Undo
          </Button>
          <button type="button" onClick={() => setUndo(null)} className={iconBtn} aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <LeadDrawer lead={deals.find((d) => d.id === openId) ?? null} onClose={() => setOpenId(null)}
        onUpdateLead={(u, note) => void updateLead(u, note)} onNotify={setNotice} />
      <Toast message={notice} />
    </div>
  );
}
