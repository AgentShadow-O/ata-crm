"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, X } from "lucide-react";
import { LeadRecord } from "@/lib/demo-data";
import { citiesOf, cityOf, leadStatus, sameTab } from "@/lib/leads";
import { useCrm } from "@/components/CrmProvider";
import { LeadDrawer } from "@/components/LeadDrawer";
import { FlipOrigin, flyOut, useFlip } from "@/components/useFlip";
import { Button, EmptyState, PageHeader, Panel, Toast, inputClass, money } from "@/components/ui";

type BoardStage = Exclude<LeadRecord["stage"], "CONNECTED" | "CLOSED_LOST">;
type SortKey = "recent" | "name" | "city" | "value" | "next";

// Sheet-synced leads carry a placeholder price, so only later stages show money.
const STAGES: { key: BoardStage; label: string; priced: boolean }[] = [
  { key: "SHEET_LEAD", label: "Sheet lead", priced: false },
  { key: "ATTEMPTING", label: "Callback", priced: false },
  { key: "CALL_BOOKED", label: "Call booked", priced: true },
  { key: "PROPOSAL", label: "Proposal sent", priced: true },
  { key: "CLOSED_WON", label: "Won", priced: true },
];

const SORTS: { value: SortKey; label: string }[] = [
  { value: "recent", label: "Recently updated" },
  { value: "name", label: "Name A to Z" },
  { value: "city", label: "City, then name" },
  { value: "value", label: "Highest value" },
  { value: "next", label: "Next call date" },
];

const PAGE_SIZE = 25;

// "CONNECTED" is a real DB stage with no column of its own: it sits with
// the callback/trying column so those deals never silently disappear.
function boardStage(stage: LeadRecord["stage"]): BoardStage | null {
  if (stage === "CONNECTED") return "ATTEMPTING";
  if (stage === "CLOSED_LOST") return null;
  return stage;
}

const COMPARE: Record<SortKey, ((a: LeadRecord, b: LeadRecord) => number) | null> = {
  recent: null,
  name: (a, b) => a.companyName.localeCompare(b.companyName),
  city: (a, b) => cityOf(a).localeCompare(cityOf(b)) || a.companyName.localeCompare(b.companyName),
  value: (a, b) => b.customMrr - a.customMrr || a.companyName.localeCompare(b.companyName),
  next: (a, b) =>
    (a.nextActionAt ?? "9999").localeCompare(b.nextActionAt ?? "9999") || a.companyName.localeCompare(b.companyName),
};

const iconBtn =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-ink max-md:h-10 max-md:w-10";

export default function PipelinePage() {
  const { leads: allDeals, updateLead, leadsLoaded, city, setCity, clients } = useCrm();

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<{ id: string; book: boolean } | null>(null);
  const [undo, setUndo] = useState<{ deal: LeadRecord; text: string } | null>(null);
  const [showLost, setShowLost] = useState(false);
  const [limits, setLimits] = useState<Partial<Record<BoardStage, number>>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>("recent");
  const [groupByCity, setGroupByCity] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<BoardStage | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const dropOrigin = useRef<FlipOrigin | null>(null);
  const [activeCol, setActiveCol] = useState(0);

  // Phone: which column is in view, and a way to jump to another one.
  const onBoardScroll = () => {
    const el = boardRef.current;
    if (!el) return;
    const left = el.getBoundingClientRect().left;
    let best = 0;
    let bestD = Infinity;
    Array.from(el.children).forEach((c, i) => {
      const d = Math.abs(c.getBoundingClientRect().left - left - 16);
      if (d < bestD) { bestD = d; best = i; }
    });
    setActiveCol((p) => (p === best ? p : best));
  };
  const jumpToCol = (i: number) => {
    const el = boardRef.current;
    const col = el?.children[i] as HTMLElement | undefined;
    if (!el || !col) return;
    el.scrollTo({ left: el.scrollLeft + col.getBoundingClientRect().left - el.getBoundingClientRect().left - 16, behavior: "smooth" });
  };

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(t);
  }, [notice]);

  const cities = useMemo(() => citiesOf(allDeals), [allDeals]);
  // Cities with open deals, for the chip row.
  const openByCity = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of allDeals) if (boardStage(d.stage)) m.set(cityOf(d), (m.get(cityOf(d)) ?? 0) + 1);
    return m;
  }, [allDeals]);

  const deals = useMemo(
    () => (city ? allDeals.filter((d) => sameTab(d.sheetTab, city)) : allDeals),
    [allDeals, city]
  );

  const { byStage, lost } = useMemo(() => {
    const map = new Map<BoardStage, LeadRecord[]>(STAGES.map((s) => [s.key, []]));
    const gone: LeadRecord[] = [];
    const q = query.trim().toLowerCase();
    for (const d of deals) {
      if (q && !`${d.companyName} ${d.ownerName} ${d.areaCity}`.toLowerCase().includes(q)) continue;
      const key = boardStage(d.stage);
      if (key) map.get(key)?.push(d);
      else gone.push(d);
    }
    const cmp = COMPARE[sort];
    if (cmp) for (const list of map.values()) list.sort(cmp);
    return { byStage: map, lost: gone };
  }, [deals, query, sort]);

  // Changes whenever a card is added, removed or ends up in a different place; drives the animation.
  const boardSignature = useMemo(
    () => STAGES.map((s) => `${s.key}:${(byStage.get(s.key) ?? []).slice(0, limits[s.key] ?? PAGE_SIZE).map((d) => d.id).join(",")}`).join("|") + (groupByCity ? "|g" : ""),
    [byStage, limits, groupByCity]
  );
  useFlip(boardRef, boardSignature, dropOrigin);

  const openCount = STAGES.reduce((n, s) => n + (byStage.get(s.key)?.length ?? 0), 0);
  const bookedValue = (byStage.get("CALL_BOOKED") ?? []).reduce((s, d) => s + d.customMrr, 0);
  // Clients are the won deals; the Won column and the Clients tab read the same data.
  const clientCompanyIds = useMemo(() => new Set(clients.map((c) => c.companyId)), [clients]);

  const move = (deal: LeadRecord, stage: LeadRecord["stage"]) => {
    if (deal.stage === stage || boardStage(deal.stage) === stage) return;
    const statusLabel: LeadRecord["statusLabel"] =
      stage === "CALL_BOOKED" ? "booked" : stage === "CLOSED_WON" ? "onboarding" : "callback";
    const label = STAGES.find((s) => s.key === stage)?.label ?? "Closed lost";
    setUndo({ deal, text: `${deal.companyName} moved to ${label}` });
    const apply = () => void updateLead({ ...deal, stage, statusLabel }, `Moved stage to ${label}`);
    // A lost deal fades away first; every other move glides across the board (see useFlip).
    if (stage === "CLOSED_LOST") void flyOut(deal.id).then(apply);
    else apply();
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

  const renderCard = (deal: LeadRecord, stage: (typeof STAGES)[number]) => {
    const status = leadStatus(deal);
    const canBook = stage.key === "SHEET_LEAD" || stage.key === "ATTEMPTING";
    return (
      <article
        key={deal.id}
        data-flip-id={deal.id}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData("text/plain", deal.id);
          e.dataTransfer.effectAllowed = "move";
          setTimeout(() => setDraggingId(deal.id), 0);
        }}
        onDragEnd={() => { setDraggingId(null); setOverStage(null); }}
        className={`cursor-grab rounded-md border border-line bg-surface px-3 pb-1.5 pt-2.5 transition-[opacity,box-shadow,border-color] duration-150 hover:border-line-strong hover:shadow-sm active:cursor-grabbing ${
          draggingId === deal.id ? "opacity-40" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => setOpen({ id: deal.id, book: false })}
          className="block max-w-full break-words text-left text-sm font-medium hover:underline max-md:-my-1.5 max-md:py-1.5"
        >
          {deal.companyName}
        </button>
        <div className="mt-0.5 text-xs text-muted">
          {!city && <div className="truncate">{cityOf(deal)}</div>}
          {stage.key === "ATTEMPTING" && <div className="truncate">{status.label}</div>}
          {stage.priced && (
            <>
              <div className="truncate" title={deal.servicePitch}>{deal.servicePitch}</div>
              {deal.customMrr > 0 ? <div className="tabular text-ink">{money(deal.customMrr)}/mo</div> : <div className="text-faint">No price yet</div>}
            </>
          )}
          {stage.key === "CLOSED_WON" && !clientCompanyIds.has(deal.id) && (
            <div className="text-warn">Setting up onboarding</div>
          )}
        </div>
        <div className="-mr-1.5 mt-1 flex items-center justify-between gap-0.5">
          {canBook ? (
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Book a call with ${deal.companyName}`}
              onClick={() => setOpen({ id: deal.id, book: true })}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Book
            </Button>
          ) : (
            <span />
          )}
          <span className="flex gap-0.5">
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
          </span>
        </div>
      </article>
    );
  };

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Pipeline"
        meta={
          <span className="tabular">
            {openCount.toLocaleString("en-GB")} {openCount === 1 ? "deal" : "deals"}
            {city ? ` in ${city}` : ""}
            {bookedValue > 0 && ` · ${money(bookedValue)}/mo booked`}
          </span>
        }
        actions={
          <>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter deals"
              aria-label="Filter deals"
              className={`${inputClass} w-full sm:w-48`}
            />
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort deals" className={`${inputClass} min-w-[12rem] flex-1 sm:w-44 sm:min-w-0 sm:flex-none`}>
              {SORTS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <Button aria-pressed={groupByCity} onClick={() => setGroupByCity(!groupByCity)} className={groupByCity ? "!bg-accent-soft !text-accent" : ""}>
              Group by city
            </Button>
            <Button aria-expanded={showLost} onClick={() => setShowLost(!showLost)}>
              Lost <span className="tabular text-muted">{lost.length}</span>
            </Button>
          </>
        }
      />

      {cities.length > 1 && (
        <div role="group" aria-label="City" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {[{ name: "", count: [...openByCity.values()].reduce((a, b) => a + b, 0) }, ...cities.map((c) => ({ name: c, count: openByCity.get(c) ?? 0 }))].map((c) => (
            <button
              key={c.name || "all"}
              type="button"
              aria-pressed={city === c.name}
              onClick={() => setCity(c.name)}
              className={`h-7 shrink-0 whitespace-nowrap rounded-md border px-3 text-xs font-medium max-md:h-9 ${
                city === c.name ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              {c.name || "All cities"} <span className="tabular opacity-70">{c.count}</span>
            </button>
          ))}
        </div>
      )}

      {/* Phone: jump between stages; the board itself swipes one column at a time. */}
      <div role="tablist" aria-label="Pipeline stage" className="no-scrollbar sticky top-14 z-20 -mx-4 flex gap-1.5 overflow-x-auto bg-canvas/95 px-4 py-2 backdrop-blur md:hidden">
        {STAGES.map((s, i) => (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={activeCol === i}
            onClick={() => jumpToCol(i)}
            className={`h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-medium ${
              activeCol === i ? "border-accent bg-accent text-white" : "border-line bg-surface text-muted"
            }`}
          >
            {s.label} <span className="tabular opacity-80">{(byStage.get(s.key) ?? []).length.toLocaleString("en-GB")}</span>
          </button>
        ))}
      </div>

      {showLost && (
        <Panel title="Lost deals" flush>
          {lost.length === 0 ? (
            <EmptyState title="No lost deals" />
          ) : (
            <ul className="max-h-72 divide-y divide-line overflow-y-auto">
              {lost.map((d) => (
                <li key={d.id} className="flex h-12 items-center justify-between gap-3 px-5 hover:bg-subtle/60">
                  <button type="button" onClick={() => setOpen({ id: d.id, book: false })} className="min-w-0 truncate text-left text-sm hover:underline">
                    {d.companyName} <span className="text-xs text-faint">{cityOf(d)}</span>
                  </button>
                  <Button size="sm" onClick={() => move(d, "ATTEMPTING")}>Reopen</Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <div
        ref={boardRef}
        onScroll={onBoardScroll}
        className="no-scrollbar -mx-4 flex scroll-pl-4 snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 md:snap-none"
      >
        {STAGES.map((stage) => {
          const items = byStage.get(stage.key) ?? [];
          const limit = limits[stage.key] ?? PAGE_SIZE;
          const shown = items.slice(0, limit);
          const hidden = items.length - limit;

          // With grouping on, cards sit under their city in A to Z order.
          const groups: { city: string; deals: LeadRecord[] }[] = groupByCity
            ? [...new Set(shown.map(cityOf))].sort((a, b) => a.localeCompare(b)).map((c) => ({ city: c, deals: shown.filter((d) => cityOf(d) === c) }))
            : [{ city: "", deals: shown }];

          return (
            <section
              key={stage.key}
              aria-label={stage.label}
              className={`flex min-w-[180px] flex-1 basis-0 flex-col rounded-lg border transition-[background-color,border-color,box-shadow] duration-150 max-md:min-w-[86%] max-md:snap-start ${
                overStage === stage.key && draggingId
                  ? "border-accent bg-accent-soft shadow-[inset_0_0_0_1px_var(--accent)]"
                  : "border-line bg-subtle"
              }`}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setOverStage(stage.key); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOverStage(null); }}
              onDrop={(e) => {
                e.preventDefault();
                setOverStage(null);
                setDraggingId(null);
                const d = allDeals.find((x) => x.id === e.dataTransfer.getData("text/plain"));
                if (d) {
                  // The card glides from the spot it was let go.
                  dropOrigin.current = { id: d.id, clientX: e.clientX, clientY: e.clientY };
                  move(d, stage.key);
                }
              }}
            >
              <header className="px-3 pb-2 pt-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="truncate text-sm font-semibold">{stage.label}</h2>
                  <span key={items.length} className="tabular inline-block text-xs text-muted animate-count-pop">{items.length.toLocaleString("en-GB")}</span>
                </div>
                <div className="tabular h-4 text-xs text-muted">
                  {stage.priced && items.some((d) => d.customMrr > 0) && `${money(items.reduce((s, d) => s + d.customMrr, 0))}/mo`}
                </div>
              </header>

              <div className="flex-1 space-y-2 px-2 pb-2">
                {items.length === 0 && <p className="py-6 text-center text-xs text-faint">No deals</p>}
                {groups.map((g) => (
                  <div key={g.city || "all"} className="space-y-2">
                    {groupByCity && (
                      <h3 className="flex items-baseline justify-between px-1 pt-1 text-xs font-medium text-muted">
                        <span className="truncate">{g.city || "No city"}</span>
                        <span className="tabular">{g.deals.length}</span>
                      </h3>
                    )}
                    {g.deals.map((deal) => renderCard(deal, stage))}
                  </div>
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
          className="fixed bottom-5 left-1/2 z-40 flex w-max max-w-[calc(100vw-2rem)] max-md:bottom-[calc(4.75rem+env(safe-area-inset-bottom))] -translate-x-1/2 items-center gap-3 rounded-lg border border-line-strong bg-surface py-2 pl-4 pr-2 text-sm shadow-pop"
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

      <LeadDrawer
        lead={allDeals.find((d) => d.id === open?.id) ?? null}
        startBooking={open?.book}
        onClose={() => setOpen(null)}
        onUpdateLead={(u, note) => void updateLead(u, note)}
        onNotify={setNotice}
        onOutcomeLogged={() => {
          // A booking started from a card's Book button is done once it is saved.
          if (open?.book) setOpen(null);
        }}
      />
      <Toast message={notice} />
    </div>
  );
}
