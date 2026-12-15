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
import { Phone, RefreshCw, Search } from "lucide-react";
import { LeadRecord } from "@/lib/demo-data";
import { CallOutcome, isCallbackDue, known, leadStatus, sameTab, showsMoney } from "@/lib/leads";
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
  /** Open straight into the booking form. */
  book?: boolean;
}

function tabTitlesFrom(data: { tabs?: { title: string }[] }): string[] {
  return (data.tabs ?? [])
    .map((t) => t.title)
    .filter((t) => t.toLowerCase() !== "list");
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
  const [syncing, setSyncing] = useState(false);
  const [savingSync, setSavingSync] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drawerRef = useRef(drawer);
  drawerRef.current = drawer;
  const leadsRef = useRef(allLeads);
  leadsRef.current = allLeads;
  // This page works on one location (sheet tab) at a time; the dropdown switches it.
  const leads = useMemo(() => allLeads.filter((l) => sameTab(l.sheetTab, selectedTab)), [allLeads, selectedTab]);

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
    setSyncing(true);
    try {
      const res = await fetch("/api/sheets/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheetUrlOrId: sheetUrl || DEFAULT_SHEET_URL,
          tabName: selectedTab,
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
        notify(`Synced ${data.imported} leads from "${selectedTab}"`);
      } else {
        notify(`No data rows found in "${selectedTab}"`);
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
    for (const l of leads) {
      if (isCallbackDue(l)) due++;
      if (l.stage === "CALL_BOOKED") booked++;
      if (l.phoneType === "MOBILE_WHATSAPP") mobile++;
    }
    return { due, booked, mobile };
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

  const openLead = (id: string) => setDrawer({ ids: [id], index: 0, isQueue: false });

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

  const syncButton = (
    <Button onClick={syncSheetTab} disabled={syncing || savingSync}>
      <RefreshCw className={`h-3.5 w-3.5 ${syncing || savingSync ? "animate-spin" : ""}`} />
      {syncing ? "Syncing" : savingSync ? "Saving" : "Sync"}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads"
        actions={
          <Button variant="primary" onClick={startCalling} disabled={savingSync || callQueue.length === 0}>
            <Phone className="h-3.5 w-3.5" />
            Start calling
          </Button>
        }
      />

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedTab}
            onChange={(e) => setSelectedTab(e.target.value)}
            aria-label="Sheet tab"
            className={`${inputClass} w-44`}
          >
            {!tabs.includes(selectedTab) && <option value={selectedTab}>{selectedTab}</option>}
            {tabs.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          {syncButton}
          <Button variant="ghost" aria-expanded={showSource} onClick={() => setShowSource((v) => !v)}>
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
          { label: "Mobile numbers", value: counts.mobile },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Lead view" options={VIEWS} value={view} onChange={setView} />
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter leads"
            aria-label="Filter leads"
            className={`${inputClass} w-56 pl-8`}
          />
        </div>
      </div>

      <Panel flush>
        {filtered.length === 0 ? (
          !leadsLoaded && leads.length === 0 ? (
            <EmptyState title="Loading leads" />
          ) : leads.length === 0 ? (
            <EmptyState title={`No leads for ${selectedTab} yet`} body="Press Sync to pull this location from the sheet." />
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
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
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
                      <tr onClick={() => openLead(lead.id)} className="h-12 cursor-pointer hover:bg-subtle/60">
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
                          {showsMoney(lead.stage) ? money(lead.customMrr) : <span className="text-faint">-</span>}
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
                          <td colSpan={6} className="px-4 py-3">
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
          drawer?.isQueue && selectedLead
            ? {
                position: drawer.index + 1,
                total: drawer.ids.length,
                onSkip: () => advanceQueue(selectedLead.id),
              }
            : undefined
        }
      />

      <Toast message={toast} />
    </div>
  );
}
