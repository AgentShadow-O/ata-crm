"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import { Download, Phone, RefreshCw, Search } from "lucide-react";
import { LeadRecord } from "@/lib/demo-data";
import { CallOutcome, citiesOf, dateInputValue, downloadCsv, isCallbackDue, known, leadStatus, sameTab, showsMoney } from "@/lib/leads";
import { isLeadTab } from "@/lib/sheetLayout";
import { LeadDrawer, OutcomeButtons } from "@/components/LeadDrawer";
import { DEFAULT_SHEET_URL, useCrm } from "@/components/CrmProvider";
import {
  Button,
  buttonClass,
  EmptyState,
  inputClass,
  money,
  PageHeader,
  Panel,
  Segmented,
  StatStrip,
  Status,
  Toast,
} from "@/components/ui";

type View = "all" | "due" | "mobile" | "booked";

const VIEWS: { value: View; label: string }[] = [
  { value: "all", label: "All" },
  { value: "due", label: "Due" },
  { value: "mobile", label: "Mobile" },
  { value: "booked", label: "Booked" },
];

const PAGE_SIZE = 50;

/** Which lead the drawer shows. A call queue is a snapshot, so it never reshuffles. */
interface DrawerState {
  ids: string[];
  index: number;
  isQueue: boolean;
  /** Opened from the list: Previous / Skip walk through the rows on screen. */
  nav?: boolean;
  /** Open straight into the booking form. */
  book?: boolean;
}

function tabTitlesFrom(data: { tabs?: { title: string }[] }): string[] {
  return (data.tabs ?? [])
    .map((t) => t.title)
    .filter(isLeadTab);
}

function matchesView(lead: LeadRecord, view: View): boolean {
  if (view === "due") return isCallbackDue(lead);
  if (view === "mobile") return lead.phoneType === "MOBILE_WHATSAPP";
  if (view === "booked") return lead.stage === "CALL_BOOKED";
  return true;
}

export default function LeadsPage() {
  // useSearchParams needs a Suspense boundary for static prerendering.
  return (
    <Suspense fallback={null}>
      <LeadsView />
    </Suspense>
  );
}

function LeadsView() {
  const {
    leads: allLeads,
    leadsLoaded,
    updateLead,
    logCallOutcome,
    saveSyncedLeads,
    sheetUrl,
    setSheetUrl,
    tabs,
    setTabs,
    tabsLoaded,
    setTabsLoaded,
    selectedTab,
    setSelectedTab,
    city,
    setCity,
    commitSheetUrl,
    settings,
  } = useCrm();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const urlView = searchParams.get("view");
  const view: View = VIEWS.find((v) => v.value === urlView)?.value ?? "all";

  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const [outcomeRow, setOutcomeRow] = useState<string | null>(null);
  const [savingRow, setSavingRow] = useState<string | null>(null);
  const [query, setQuery] = useState(urlQuery);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showSource, setShowSource] = useState(false);
  const [showTools, setShowTools] = useState(false); // phones: Export and Sheet source stay tucked away until asked for
  const [syncing, setSyncing] = useState(false);
  const [savingSync, setSavingSync] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drawerRef = useRef(drawer);
  drawerRef.current = drawer;
  const leadsRef = useRef(allLeads);
  leadsRef.current = allLeads;
  // The city filter is shared with Pipeline and Clients ("" = all cities).
  const leads = useMemo(() => (city ? allLeads.filter((l) => sameTab(l.sheetTab, city)) : allLeads), [allLeads, city]);
  const cityOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const n of [...tabs, ...citiesOf(allLeads)]) if (!names.has(n.toLowerCase())) names.set(n.toLowerCase(), n);
    return [...names.values()].sort((a, b) => a.localeCompare(b));
  }, [tabs, allLeads]);
  // What Sync pulls: the city being viewed.
  const syncTab = city || "";
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState("");
  const [bulkDate, setBulkDate] = useState(() => dateInputValue(1));

  // Header search (?q=...) stays in sync even when already on this page.
  useEffect(() => {
    setQuery(urlQuery);
  }, [urlQuery]);

  // Not keyed on `leads`: the background poll would undo "Show more".
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, view]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  // The view lives in the URL so links like /leads?view=due always apply.
  const setView = (next: View) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "all") params.delete("view");
    else params.set("view", next);
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };

  // Auto-discover tabs from the linked sheet once per session (not on every visit).
  useEffect(() => {
    if (tabsLoaded) return;
    const controller = new AbortController();
    fetch("/api/sheets/tabs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sheetUrlOrId: sheetUrl || DEFAULT_SHEET_URL }),
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((data) => {
        const titles = tabTitlesFrom(data);
        if (titles.length) {
          setTabs(titles);
          if (!titles.includes(selectedTab)) setSelectedTab(titles[0]);
          setTabsLoaded(true);
        }
      })
      .catch(() => {});
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabsLoaded]);

  const loadTabs = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/sheets/tabs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sheetUrlOrId: sheetUrl || DEFAULT_SHEET_URL }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Connect Google in Settings first");
      } else {
        const titles = tabTitlesFrom(data);
        if (titles.length) {
          setTabs(titles);
          setTabsLoaded(true);
          if (!titles.includes(selectedTab)) setSelectedTab(titles[0]);
          notify(`Loaded ${titles.length} tabs`);
          commitSheetUrl();
        } else {
          notify("No tabs found in that sheet");
        }
      }
    } catch {
      notify("Could not reach Google Sheets");
    } finally {
      setSyncing(false);
    }
  };

  const syncSheetTab = async () => {
    if (!syncTab) return;
    setSyncing(true);
    try {
      const res = await fetch("/api/sheets/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheetUrlOrId: sheetUrl || DEFAULT_SHEET_URL,
          tabName: syncTab,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Connect Google in Settings to sync live rows");
      } else if (data.leads?.length) {
        // Rows show instantly; saving to the DB continues in the background.
        // Until it finishes the rows have temporary ids, so calling is paused.
        setSavingSync(true);
        setOutcomeRow(null);
        void saveSyncedLeads(data.leads, data.spreadsheetId).finally(() =>
          setSavingSync(false)
        );
        notify(`Synced ${data.imported} leads from "${syncTab}"`);
      } else {
        notify(data.note || `No data rows found in "${syncTab}"`);
      }
    } catch {
      notify("Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return leads.filter(
      (l) =>
        matchesView(l, view) &&
        (!q ||
          l.companyName.toLowerCase().includes(q) ||
          known(l.ownerName).toLowerCase().includes(q) ||
          known(l.phone).toLowerCase().includes(q))
    );
  }, [leads, query, view]);

  const counts = useMemo(() => {
    let due = 0;
    let booked = 0;
    let mobile = 0;
    let landline = 0;
    let other = 0;
    for (const l of leads) {
      if (isCallbackDue(l)) due++;
      if (l.stage === "CALL_BOOKED") booked++;
      if (l.phoneType === "MOBILE_WHATSAPP") mobile++;
      else if (l.phoneType === "LANDLINE") landline++;
      else other++;
    }
    return { due, booked, mobile, landline, other };
  }, [leads]);

  // Due callbacks first; otherwise whatever is on screen that can still be called.
  const callQueue = useMemo(() => {
    const callable = filtered.filter(
      (l) =>
        known(l.phone) &&
        l.stage !== "CLOSED_WON" &&
        l.stage !== "CLOSED_LOST" &&
        l.stage !== "PROPOSAL" &&
        (view === "booked" || l.stage !== "CALL_BOOKED")
    );
    const due = callable.filter((l) => isCallbackDue(l));
    return due.length ? due : callable;
  }, [filtered, view]);

  const openLead = (id: string) => {
    const ids = filtered.map((l) => l.id);
    setDrawer({ ids, index: Math.max(0, ids.indexOf(id)), isQueue: false, nav: true });
  };

  /** Skip / Previous: move through the rows without logging anything. */
  const stepLead = (fromId: string, by: 1 | -1) => {
    const state = drawerRef.current;
    if (!state || state.ids[state.index] !== fromId) return;
    let index = state.index + by;
    while (index >= 0 && index < state.ids.length && !leadsRef.current.some((l) => l.id === state.ids[index])) {
      index += by;
    }
    if (index < 0) return;
    if (index >= state.ids.length) {
      if (state.isQueue) {
        setDrawer(null);
        notify("Call queue finished");
      } else {
        notify("That was the last lead");
      }
      return;
    }
    setDrawer({ ...state, index });
  };

  const startCalling = () =>
    setDrawer({ ids: callQueue.map((l) => l.id), index: 0, isQueue: true });

  const advanceQueue = (fromId: string) => {
    const state = drawerRef.current;
    // Ignore a late save if the drawer was closed or moved on meanwhile.
    if (!state?.isQueue || state.ids[state.index] !== fromId) return;
    let index = state.index + 1;
    while (index < state.ids.length && !leadsRef.current.some((l) => l.id === state.ids[index])) {
      index++;
    }
    if (index >= state.ids.length) {
      setDrawer(null);
      notify("Call queue finished");
    } else {
      setDrawer({ ...state, index });
    }
  };

  const logFromRow = async (lead: LeadRecord, outcome: CallOutcome, callbackDate?: string) => {
    setSavingRow(lead.id);
    const ok = await logCallOutcome(lead, outcome, { callbackDate, onSheet: notify });
    setSavingRow(null);
    if (ok) setOutcomeRow(null);
  };

  const selectedLead = drawer
    ? (allLeads.find((l) => l.id === drawer.ids[drawer.index]) ?? null)
    : null;
  const visible = filtered.slice(0, visibleCount);

  const exportCsv = () => {
    downloadCsv(`leads-${(city || "all-cities").toLowerCase()}-${dateInputValue()}.csv`, [
      ["Company", "Contact", "Phone", "Phone type", "City", "Area", "Stage", "Next call", "Service", "Monthly price", "Website", "Keyword", "Competitor"],
      ...filtered.map((l) => [
        l.companyName,
        known(l.ownerName),
        known(l.phone),
        l.phoneType,
        l.sheetTab,
        l.areaCity,
        l.stage,
        l.nextActionAt ? new Date(l.nextActionAt).toLocaleDateString("en-GB") : "",
        l.servicePitch,
        showsMoney(l.stage) ? l.customMrr : "",
        l.website,
        l.keyword,
        l.competitorName,
      ]),
    ]);
    notify(`Exported ${filtered.length} leads`);
  };

  /** Pull every city from the sheet one after the other, so nothing is stale. */
  const syncAllCities = async () => {
    const list = tabs.filter(isLeadTab);
    if (list.length === 0 || syncing || savingSync) return;
    setSyncing(true);
    setOutcomeRow(null);
    let total = 0;
    let failed = 0;
    for (let i = 0; i < list.length; i++) {
      notify(`Syncing ${list[i]} (${i + 1} of ${list.length})`);
      try {
        const res = await fetch("/api/sheets/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sheetUrlOrId: sheetUrl || DEFAULT_SHEET_URL, tabName: list[i] }),
        });
        const data = await res.json();
        if (!res.ok) {
          failed++;
          if (i === 0) {
            notify(data.error || "Connect Google in Settings to sync live rows");
            break;
          }
          continue;
        }
        if (data.leads?.length) {
          setSavingSync(true);
          if (await saveSyncedLeads(data.leads, data.spreadsheetId)) total += data.imported ?? data.leads.length;
          else failed++;
          setSavingSync(false);
        }
      } catch {
        failed++;
      }
    }
    setSyncing(false);
    setSavingSync(false);
    notify(failed ? `Synced ${total} leads, ${failed} cities failed` : `Synced ${total} leads from ${list.length} cities`);
  };

  const toggleSelected = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /** Log the same outcome on every ticked lead (won clients are skipped). */
  const bulkOutcome = async (outcome: CallOutcome, callbackDate?: string) => {
    const targets = allLeads.filter((l) => selected.has(l.id) && l.stage !== "CLOSED_WON");
    if (targets.length === 0) return;
    let done = 0;
    for (const lead of targets) {
      setBulkBusy(`Saving ${done + 1} of ${targets.length}`);
      if (await logCallOutcome(lead, outcome, { callbackDate })) done++;
    }
    setBulkBusy("");
    setSelected(new Set());
    notify(done === targets.length ? `Updated ${done} leads` : `Updated ${done} of ${targets.length} leads`);
  };

  const syncButton = (
    <Button
      onClick={syncSheetTab}
      disabled={syncing || savingSync || !syncTab}
      title={syncTab ? undefined : "Pick a city to sync it, or use Sync all"}
    >
      <RefreshCw className={`h-3.5 w-3.5 ${syncing || savingSync ? "animate-spin" : ""}`} />
      {syncing ? "Syncing" : savingSync ? "Saving" : syncTab ? `Sync ${syncTab}` : "Sync"}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads"
        actions={
          <Button variant="primary" className="max-sm:w-full max-sm:!h-11" onClick={startCalling} disabled={savingSync || callQueue.length === 0}>
            <Phone className="h-3.5 w-3.5" />
            Start calling
          </Button>
        }
      />

      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <select
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              if (e.target.value) setSelectedTab(e.target.value);
              setSelected(new Set());
            }}
            aria-label="City"
            className={`${inputClass} col-span-2 w-full sm:w-48`}
          >
            <option value="">All cities ({allLeads.length})</option>
            {cityOptions.map((t) => (
              <option key={t} value={t}>
                {t} ({allLeads.filter((l) => sameTab(l.sheetTab, t)).length})
              </option>
            ))}
          </select>
          {syncButton}
          <Button onClick={syncAllCities} disabled={syncing || savingSync} title="Pull every city from the sheet">
            Sync all
          </Button>
          <Button variant="ghost" className="col-span-2 sm:hidden" aria-expanded={showTools} onClick={() => setShowTools((v) => !v)}>
            {showTools ? "Hide tools" : "More tools"}
          </Button>
          <Button variant="secondary" className={`${showTools ? "" : "max-sm:hidden"} sm:!border-transparent sm:!bg-transparent sm:!text-muted sm:hover:!bg-subtle sm:hover:!text-ink`} onClick={exportCsv} disabled={filtered.length === 0} title="Download the leads on screen as a CSV">
            <Download className="h-3.5 w-3.5" />
            Export
          </Button>
          <Button variant="secondary" className={`${showTools ? "" : "max-sm:hidden"} sm:!border-transparent sm:!bg-transparent sm:!text-muted sm:hover:!bg-subtle sm:hover:!text-ink`} aria-expanded={showSource} onClick={() => setShowSource((v) => !v)}>
            Sheet source
          </Button>
        </div>
        {showSource && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={sheetUrl}
              onChange={(e) => setSheetUrl(e.target.value)}
              placeholder="Google Sheet URL"
              aria-label="Google Sheet URL"
              className={`${inputClass} w-full max-w-xl flex-1`}
            />
            <Button onClick={loadTabs} disabled={syncing}>
              Load tabs
            </Button>
          </div>
        )}
      </div>

      <StatStrip
        items={[
          { label: "Leads", value: leads.length },
          { label: "Callbacks due", value: counts.due },
          { label: "Calls booked", value: counts.booked },
          { label: "Mobile numbers", value: counts.mobile, hint: `${counts.landline} landline · ${counts.other} other. All can be called.` },
        ]}
      />

      {selected.size > 0 && (
        <div role="region" aria-label="Bulk actions" className="flex flex-wrap items-center gap-2 rounded-lg border border-accent bg-accent-soft px-4 py-2.5 text-sm max-md:fixed max-md:inset-x-3 max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] max-md:z-[38] max-md:bg-surface max-md:shadow-pop max-md:ring-1 max-md:ring-accent">
          <span className="tabular font-medium">{bulkBusy || `${selected.size} selected`}</span>
          <Button size="sm" disabled={Boolean(bulkBusy)} onClick={() => void bulkOutcome("NO_ANSWER")}>No answer</Button>
          <Button size="sm" disabled={Boolean(bulkBusy)} onClick={() => void bulkOutcome("GATEKEEPER")}>Gatekeeper</Button>
          <span className="flex items-center gap-1.5">
            <input type="date" min={dateInputValue()} value={bulkDate} onChange={(e) => setBulkDate(e.target.value)} aria-label="Callback date for selected leads" className={`${inputClass} !h-7 w-36 text-xs max-md:!h-9`} />
            <Button size="sm" disabled={Boolean(bulkBusy)} onClick={() => void bulkOutcome("CALLBACK", bulkDate)}>Callback</Button>
          </span>
          <Button size="sm" variant="danger" disabled={Boolean(bulkBusy)} onClick={() => void bulkOutcome("LOST")}>Not interested</Button>
          <Button size="sm" variant="ghost" className="ml-auto" disabled={Boolean(bulkBusy)} onClick={() => setSelected(new Set())}>Clear</Button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Lead view" options={VIEWS} value={view} onChange={setView} />
        <div className="relative max-sm:w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter leads"
            aria-label="Filter leads"
            className={`${inputClass} w-full pl-8 sm:w-56`}
          />
        </div>
      </div>

      <Panel flush>
        {filtered.length === 0 ? (
          !leadsLoaded && leads.length === 0 ? (
            <EmptyState title="Loading leads" />
          ) : leads.length === 0 ? (
            <EmptyState title={city ? `No leads for ${city} yet` : "No leads synced yet"} body={city ? "Press Sync to pull this city from the sheet." : "Pick a city and press Sync, or press Sync all."} />
          ) : (
            <EmptyState
              title={view === "due" && !query ? "No callbacks due" : "Nothing matches"}
              action={
                <Button
                  onClick={() => {
                    setQuery("");
                    setView("all");
                  }}
                >
                  Show all leads
                </Button>
              }
            />
          )
        ) : (
          <>
          <ul className="divide-y divide-line md:hidden">
            {visible.map((lead) => {
              const status = leadStatus(lead);
              const phone = known(lead.phone);
              const expanded = outcomeRow === lead.id;
              return (
                <li key={lead.id} className={selected.has(lead.id) ? "bg-accent-soft/50" : ""}>
                  <div className="flex items-start gap-3 px-4 pt-3">
                    <input
                      type="checkbox"
                      className="mt-1 h-5 w-5 shrink-0 accent-accent"
                      aria-label={`Select ${lead.companyName}`}
                      checked={selected.has(lead.id)}
                      onChange={() => toggleSelected(lead.id)}
                    />
                    <button type="button" onClick={() => openLead(lead.id)} className="min-w-0 flex-1 text-left">
                      <span className="block break-words text-[15px] font-medium leading-snug">{lead.companyName}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                        <span>{lead.sheetTab}</span>
                        <Status tone={status.tone}>{status.label}</Status>
                        {showsMoney(lead.stage) && lead.customMrr > 0 && <span className="tabular text-ink">{money(lead.customMrr)}/mo</span>}
                      </span>
                      {(known(lead.ownerName) || phone) && (
                        <span className="tabular mt-0.5 block text-xs text-muted">
                          {known(lead.ownerName) && lead.ownerName !== lead.companyName ? `${lead.ownerName} · ` : ""}
                          {phone || "No number"}
                        </span>
                      )}
                    </button>
                  </div>
                  <div className="flex items-center gap-2 px-4 pb-3 pl-[3.25rem] pt-2.5">
                    {phone ? (
                      <a href={`tel:${phone.replace(/\s+/g, "")}`} aria-label={`Call ${lead.companyName}`} className={`${buttonClass("primary")} flex-1`}>
                        <Phone className="h-4 w-4" />
                        Call
                      </a>
                    ) : (
                      <span className="flex h-10 flex-1 items-center justify-center rounded-md border border-dashed border-line-strong text-xs text-faint">No number</span>
                    )}
                    {lead.stage !== "CLOSED_WON" && (
                      <Button
                        className="flex-1"
                        aria-expanded={expanded}
                        aria-label={`Log call outcome for ${lead.companyName}`}
                        disabled={savingSync}
                        onClick={() => setOutcomeRow(expanded ? null : lead.id)}
                      >
                        Outcome
                      </Button>
                    )}
                  </div>
                  {expanded && lead.stage !== "CLOSED_WON" && (
                    <div className="border-t border-line bg-subtle/60 px-4 py-3">
                      <OutcomeButtons
                        onBook={() => {
                          setOutcomeRow(null);
                          setDrawer({ ids: [lead.id], index: 0, isQueue: false, book: true });
                        }}
                        busy={savingRow === lead.id}
                        onPick={(outcome, date) => void logFromRow(lead, outcome, date)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th className="w-10 pl-4 py-2.5">
                    <input
                      type="checkbox"
                      className="accent-accent"
                      aria-label="Select all leads on screen"
                      checked={visible.length > 0 && visible.every((l) => selected.has(l.id))}
                      onChange={(e) => setSelected(e.target.checked ? new Set(visible.map((l) => l.id)) : new Set())}
                    />
                  </th>
                  <th className="px-4 py-2.5 font-medium">Company</th>
                  <th className="hidden px-4 py-2.5 font-medium md:table-cell">Contact</th>
                  <th className="hidden px-4 py-2.5 font-medium xl:table-cell">Service</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="hidden px-4 py-2.5 text-right font-medium lg:table-cell">Monthly</th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((lead) => {
                  const status = leadStatus(lead);
                  const phone = known(lead.phone);
                  const expanded = outcomeRow === lead.id;
                  return (
                    <React.Fragment key={lead.id}>
                      <tr onClick={() => openLead(lead.id)} className={`h-12 cursor-pointer hover:bg-subtle/60 ${selected.has(lead.id) ? "bg-accent-soft/50" : ""}`}>
                        <td className="w-10 pl-4 py-2" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            className="accent-accent"
                            aria-label={`Select ${lead.companyName}`}
                            checked={selected.has(lead.id)}
                            onChange={() => toggleSelected(lead.id)}
                          />
                        </td>
                        <td className="px-4 py-2">
                          <button type="button" className="text-left font-medium hover:underline">
                            {lead.companyName}
                          </button>
                          <div className="text-xs text-faint">
                            {lead.sheetTab}
                            {lead.sheetRow >= 3 && ` row ${lead.sheetRow}`}
                          </div>
                        </td>
                        <td className="hidden px-4 py-2 md:table-cell">
                          {known(lead.ownerName) && <div>{lead.ownerName}</div>}
                          <div className="tabular whitespace-nowrap text-xs text-muted">{phone || "No number"}</div>
                        </td>
                        <td className="hidden px-4 py-2 text-muted xl:table-cell">{lead.servicePitch}</td>
                        <td className="px-4 py-2">
                          <Status tone={status.tone}>{status.label}</Status>
                        </td>
                        <td className="tabular hidden px-4 py-2 text-right lg:table-cell">
                          {showsMoney(lead.stage) && lead.customMrr > 0 ? money(lead.customMrr) : <span className="text-faint">-</span>}
                        </td>
                        <td className="px-4 py-2" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            {phone && (
                              <a
                                href={`tel:${phone.replace(/\s+/g, "")}`}
                                aria-label={`Call ${lead.companyName}`}
                                className={buttonClass("secondary", "sm")}
                              >
                                <Phone className="h-3 w-3" />
                                Call
                              </a>
                            )}
                            {lead.stage !== "CLOSED_WON" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-expanded={expanded}
                                aria-label={`Log call outcome for ${lead.companyName}`}
                                disabled={savingSync}
                                onClick={() => setOutcomeRow(expanded ? null : lead.id)}
                              >
                                Outcome
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {expanded && lead.stage !== "CLOSED_WON" && (
                        <tr className="bg-subtle/60">
                          <td colSpan={7} className="px-4 py-3">
                            <div className="flex justify-start md:justify-end">
                              <OutcomeButtons
                                onBook={() => {
                                  setOutcomeRow(null);
                                  setDrawer({ ids: [lead.id], index: 0, isQueue: false, book: true });
                                }}
                                busy={savingRow === lead.id}
                                onPick={(outcome, date) => void logFromRow(lead, outcome, date)}
                              />
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Panel>

      {filtered.length > visibleCount && (
        <div className="flex items-center justify-center gap-3 text-xs text-muted">
          <span className="tabular">
            Showing {visibleCount} of {filtered.length}
          </span>
          <Button size="sm" onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}>
            Show {Math.min(PAGE_SIZE, filtered.length - visibleCount)} more
          </Button>
        </div>
      )}

      <LeadDrawer
        lead={selectedLead}
        startBooking={drawer?.book}
        onClose={() => setDrawer(null)}
        onUpdateLead={(updated, note) => void updateLead(updated, note)}
        onNotify={notify}
        onOutcomeLogged={advanceQueue}
        queue={
          (drawer?.isQueue || drawer?.nav) && selectedLead
            ? {
                position: drawer.index + 1,
                total: drawer.ids.length,
                label: drawer.isQueue ? "Call queue" : "Leads",
                onSkip: () => stepLead(selectedLead.id, 1),
                onPrev: () => stepLead(selectedLead.id, -1),
              }
            : undefined
        }
      />

      <Toast message={toast} />
    </div>
  );
}
