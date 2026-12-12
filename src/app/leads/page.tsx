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
import { LeadRecord } from "@/lib/demo-data";
import { LeadDrawer } from "@/components/LeadDrawer";
import { DEFAULT_SHEET_URL, useCrm } from "@/components/CrmProvider";
import { Phone, RefreshCw, Plus, Search, FileSpreadsheet } from "lucide-react";

const STATUS_STYLE: Record<LeadRecord["statusLabel"], string> = {
  booked: "bg-warn-soft text-warn",
  "top 3 hit": "bg-ok-soft text-ok",
  onboarding: "bg-danger-soft text-danger",
  callback: "bg-accent-soft text-accent",
  "sheet lead": "bg-subtle text-muted",
};

type SmartView = "ALL" | "MOBILE" | "CALLBACK" | "BOOKED";

const PAGE_SIZE = 50;

function tabTitlesFrom(data: { tabs?: { title: string }[] }): string[] {
  return (data.tabs ?? [])
    .map((t) => t.title)
    .filter((t) => t.toLowerCase() !== "list");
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
    leads,
    updateLead,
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

  const [selectedLead, setSelectedLead] = useState<LeadRecord | null>(null);
  const [query, setQuery] = useState(urlQuery);
  const [smartView, setSmartView] = useState<SmartView>("ALL");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Header search (?q=...) stays in sync even when already on this page.
  useEffect(() => {
    setQuery(urlQuery);
  }, [urlQuery]);

  // Reset the window whenever the result set changes.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, smartView, leads]);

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
          notify(`Loaded ${titles.length} city tabs from Google Sheets`);
        } else {
          notify("No tabs found in that sheet");
        }
      }
    } catch {
      notify("Could not reach Google Sheets API");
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
        void saveSyncedLeads(data.leads, data.spreadsheetId);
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
    return leads.filter((l) => {
      const matchesQ =
        !q ||
        l.companyName.toLowerCase().includes(q) ||
        l.ownerName.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q);
      if (!matchesQ) return false;
      if (smartView === "MOBILE") return l.phoneType === "MOBILE_WHATSAPP";
      if (smartView === "CALLBACK") return l.statusLabel === "callback";
      if (smartView === "BOOKED") return l.statusLabel === "booked";
      return true;
    });
  }, [leads, query, smartView]);

  // One pass for all four KPI tiles instead of four filters per render.
  const kpis = useMemo(() => {
    let callbacks = 0;
    let booked = 0;
    let mobile = 0;
    for (const l of leads) {
      if (l.statusLabel === "callback") callbacks++;
      else if (l.statusLabel === "booked") booked++;
      if (l.phoneType === "MOBILE_WHATSAPP") mobile++;
    }
    return { callbacks, booked, mobile };
  }, [leads]);

  const handleCallOutcome = async (
    lead: LeadRecord,
    outcome: "Callback" | "Booked"
  ) => {
    const nextStatus = outcome === "Booked" ? "booked" : "callback";
    const nextStage = outcome === "Booked" ? "CALL_BOOKED" : "ATTEMPTING";

    void updateLead(
      { ...lead, stage: nextStage, statusLabel: nextStatus },
      `Cold call outcome: ${outcome}`
    );

    // Attempt live write-back to Google Sheets if connected
    try {
      const res = await fetch("/api/sheets/sync", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheetUrlOrId: sheetUrl || DEFAULT_SHEET_URL,
          tabName: lead.sheetTab,
          rowNumber: lead.sheetRow,
          outcome,
          callDate: new Date().toLocaleDateString("en-GB"),
        }),
      });
      if (res.ok) {
        notify(`Logged "${outcome}" & wrote back to Row ${lead.sheetRow}`);
        return;
      }
    } catch {
      // Fallback notification below
    }
    notify(`Logged "${outcome}" in CRM (connect Google for live sheet write-back)`);
  };

  const visible = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
            Cold Call & Google Sheets Sync
          </h1>
          <p className="text-xs text-muted mt-1">
            Pull leads straight from your Google Sheets without re-entering data.
          </p>
        </div>
      </div>

      {/* Live Google Sheet Connector Bar */}
      <div className="bento-card p-4 flex flex-wrap items-center gap-3">
        <FileSpreadsheet className="w-4 h-4 text-accent shrink-0" />
        <input
          value={sheetUrl}
          onChange={(e) => setSheetUrl(e.target.value)}
          placeholder="Paste Google Sheet URL..."
          aria-label="Google Sheet URL"
          className="flex-1 min-w-[220px] bg-surface border border-line rounded-xl px-3 py-2 text-xs text-ink focus:outline-none focus:border-accent"
        />
        <button
          onClick={loadTabs}
          disabled={syncing}
          className="px-3 py-2 rounded-xl bg-subtle border border-line text-xs text-accent hover:bg-accent-soft transition disabled:opacity-60"
        >
          Load Tabs
        </button>
        <select
          value={selectedTab}
          onChange={(e) => setSelectedTab(e.target.value)}
          aria-label="Sheet tab"
          className="bg-surface border border-line rounded-xl px-3 py-2 text-xs text-ink"
        >
          {!tabs.includes(selectedTab) && (
            <option value={selectedTab}>{selectedTab}</option>
          )}
          {tabs.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <button
          onClick={syncSheetTab}
          disabled={syncing}
          className="px-4 py-2 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent-hover flex items-center gap-1.5 transition disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing..." : "Sync Sheet"}
        </button>
      </div>

      {/* 4 Colored Top-Strip KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bento-card overflow-hidden">
          <div className="bg-accent text-white px-4 py-2 text-xs font-semibold">
            Sheet Leads (Synced)
          </div>
          <div className="p-4 flex items-center gap-3">
            <span className="text-3xl font-bold font-mono-num text-ink">
              {leads.length}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-accent-soft text-accent text-[10px] font-semibold">
              {selectedTab}
            </span>
          </div>
        </div>

        <div className="bento-card overflow-hidden">
          <div className="bg-danger text-white px-4 py-2 text-xs font-semibold">
            Callbacks Due
          </div>
          <div className="p-4 flex items-center gap-3">
            <span className="text-3xl font-bold font-mono-num text-ink">
              {kpis.callbacks}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-danger-soft text-danger text-[10px] font-semibold">
              Follow up
            </span>
          </div>
        </div>

        <div className="bento-card overflow-hidden">
          <div className="bg-warn-bar text-ink px-4 py-2 text-xs font-semibold">
            Calls Booked
          </div>
          <div className="p-4 flex items-center gap-3">
            <span className="text-3xl font-bold font-mono-num text-ink">
              {kpis.booked}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-ok-soft text-ok text-[10px] font-semibold">
              Google Cal
            </span>
          </div>
        </div>

        <div className="bento-card overflow-hidden">
          <div className="bg-ok text-white px-4 py-2 text-xs font-semibold">
            Mobile Verified
          </div>
          <div className="p-4 flex items-center gap-3">
            <span className="text-3xl font-bold font-mono-num text-ink">
              {kpis.mobile}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-ok-soft text-ok text-[10px] font-semibold">
              Direct Dial
            </span>
          </div>
        </div>
      </div>

      {/* Smart Views + Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["ALL", "All Leads"],
              ["MOBILE", "Ready to Call (Mobile)"],
              ["CALLBACK", "Callbacks Due"],
              ["BOOKED", "Booked Calls"],
            ] as [SmartView, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setSmartView(key)}
              aria-pressed={smartView === key}
              className={
                smartView === key
                  ? "px-3 py-1.5 rounded-full bg-accent text-white text-xs font-medium"
                  : "px-3 py-1.5 rounded-full bg-surface border border-line text-muted text-xs hover:text-ink hover:bg-subtle"
              }
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter leads..."
              aria-label="Filter leads"
              className="bg-surface border border-line rounded-xl pl-8 pr-3.5 py-2 text-xs text-ink w-48 focus:outline-none focus:border-accent"
            />
          </div>
          <button
            onClick={() => setSelectedLead(filtered[0] ?? null)}
            disabled={filtered.length === 0}
            className="px-4 py-2 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent-hover flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Inspect Lead
          </button>
        </div>
      </div>

      {/* Data Table */}
      <div className="bento-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-line text-muted uppercase tracking-wider text-[10px]">
              <th className="py-3.5 px-4">Company & Row</th>
              <th className="py-3.5 px-4">Owner / Phone</th>
              <th className="py-3.5 px-4">Service Pitch</th>
              <th className="py-3.5 px-4">Custom Price</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4">1-Click Cold Call</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((lead) => (
              <tr
                key={lead.id}
                onClick={() => setSelectedLead(lead)}
                className="hover:bg-subtle transition cursor-pointer"
              >
                <td className="py-3.5 px-4">
                  <div className="font-medium text-ink">{lead.companyName}</div>
                  <div className="text-[11px] text-muted">
                    {lead.sheetTab} · Row {lead.sheetRow}
                  </div>
                </td>
                <td className="py-3.5 px-4">
                  <div className="text-ink">{lead.ownerName}</div>
                  <div className="text-[11px] text-muted font-mono-num">
                    {lead.phone}
                  </div>
                </td>
                <td className="py-3.5 px-4 text-muted">{lead.servicePitch}</td>
                <td className="py-3.5 px-4 font-mono-num text-ink">
                  £{lead.customMrr.toLocaleString()}/mo
                </td>
                <td className="py-3.5 px-4">
                  <span
                    className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-medium ${STATUS_STYLE[lead.statusLabel]}`}
                  >
                    {lead.statusLabel}
                  </span>
                </td>
                <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    {lead.phone && lead.phone !== "Not listed" ? (
                      <a
                        href={`tel:${lead.phone.replace(/\s+/g, "")}`}
                        className="px-2.5 py-1 rounded-lg bg-subtle text-ink hover:bg-accent-soft flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3 text-accent" />
                        Call
                      </a>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-subtle text-muted flex items-center gap-1 cursor-not-allowed">
                        <Phone className="w-3 h-3" />
                        No #
                      </span>
                    )}
                    <button
                      onClick={() => handleCallOutcome(lead, "Callback")}
                      className="px-2.5 py-1 rounded-lg bg-surface border border-line text-muted hover:text-ink hover:bg-subtle"
                    >
                      Callback
                    </button>
                    <button
                      onClick={() => handleCallOutcome(lead, "Booked")}
                      className="px-2.5 py-1 rounded-lg bg-accent text-white font-medium hover:bg-accent-hover"
                    >
                      Book Call
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-muted">
                  No leads match this view.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > visibleCount && (
        <div className="flex items-center justify-center gap-3 text-xs text-muted">
          <span>
            Showing {visibleCount} of {filtered.length}
          </span>
          <button
            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            className="px-3 py-1.5 rounded-xl bg-surface border border-line text-accent hover:bg-accent-soft"
          >
            Show {Math.min(PAGE_SIZE, filtered.length - visibleCount)} more
          </button>
        </div>
      )}

      <LeadDrawer
        lead={selectedLead}
        onClose={() => setSelectedLead(null)}
        onUpdateLead={(updated, note) => {
          void updateLead(updated, note);
          setSelectedLead(updated);
        }}
        onNotify={notify}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-[60] bg-ink text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-md"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
