"use client";

import React, { useState } from "react";
import { LeadRecord } from "@/lib/demo-data";
import { LeadDrawer } from "@/components/LeadDrawer";
import { DEFAULT_SHEET_URL, useCrm } from "@/components/CrmProvider";
import { Phone, RefreshCw, Plus, Search, FileSpreadsheet } from "lucide-react";

const STATUS_STYLE: Record<LeadRecord["statusLabel"], string> = {
  booked: "bg-[#2B2416] text-[#FCD97B]",
  "top 3 hit": "bg-[#193524] text-[#6EE7A0]",
  onboarding: "bg-[#381E1A] text-[#F08A6C]",
  callback: "bg-[#162447] text-[#60A5FA]",
  "sheet lead": "bg-[#141D36] text-[#D4DCF0]",
};

type SmartView = "ALL" | "MOBILE" | "CALLBACK" | "BOOKED";

export default function LeadsPage() {
  const {
    leads,
    updateLead,
    saveSyncedLeads,
    sheetUrl,
    setSheetUrl,
    tabs,
    setTabs,
    selectedTab,
    setSelectedTab,
  } = useCrm();
  const [selectedLead, setSelectedLead] = useState<LeadRecord | null>(null);
  const [query, setQuery] = useState("");
  const [smartView, setSmartView] = useState<SmartView>("ALL");

  React.useEffect(() => {
    const qParam = new URLSearchParams(window.location.search).get("q");
    if (qParam) setQuery(qParam);

    // Auto-discover all tabs from the linked Google Sheet on load
    fetch("/api/sheets/tabs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sheetUrlOrId: sheetUrl || DEFAULT_SHEET_URL }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.tabs?.length) {
          const titles = data.tabs
            .map((t: { title: string }) => t.title)
            .filter((t: string) => t.toLowerCase() !== "list");
          if (titles.length) {
            setTabs(titles);
            if (!titles.includes(selectedTab)) setSelectedTab(titles[0]);
          }
        }
      })
      .catch(() => {});
  }, []);

  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const loadTabs = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/sheets/tabs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sheetUrlOrId: sheetUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Connect Google in Settings first");
      } else if (data.tabs?.length) {
        const titles = data.tabs
          .map((t: { title: string }) => t.title)
          .filter((t: string) => t.toLowerCase() !== "list");
        if (titles.length) {
          setTabs(titles);
          if (!titles.includes(selectedTab)) setSelectedTab(titles[0]);
          notify(`Loaded ${titles.length} city tabs from Google Sheets`);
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
          sheetUrlOrId: sheetUrl,
          tabName: selectedTab,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Connect Google in Settings to sync live rows");
      } else if (data.leads?.length) {
        await saveSyncedLeads(data.leads, data.spreadsheetId);
        notify(`Synced & saved ${data.imported} leads from "${selectedTab}"`);
      } else {
        notify(`No data rows found in "${selectedTab}"`);
      }
    } catch {
      notify("Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const filtered = leads.filter((l) => {
    const q = query.toLowerCase();
    const matchesQ =
      !q ||
      l.companyName.toLowerCase().includes(q) ||
      l.ownerName.toLowerCase().includes(q) ||
      l.phone.includes(q);
    if (!matchesQ) return false;
    if (smartView === "MOBILE") return l.phoneType === "MOBILE_WHATSAPP";
    if (smartView === "CALLBACK") return l.statusLabel === "callback";
    if (smartView === "BOOKED") return l.statusLabel === "booked";
    return true;
  });

  const handleCallOutcome = async (
    lead: LeadRecord,
    outcome: "Callback" | "Booked"
  ) => {
    const nextStatus = outcome === "Booked" ? "booked" : "callback";
    const nextStage = outcome === "Booked" ? "CALL_BOOKED" : "ATTEMPTING";

    await updateLead(
      { ...lead, stage: nextStage, statusLabel: nextStatus },
      `Cold call outcome: ${outcome}`
    );

    // Attempt live write-back to Google Sheets if connected
    try {
      const res = await fetch("/api/sheets/sync", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheetUrlOrId: sheetUrl,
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Cold Call & Google Sheets Sync
          </h1>
          <p className="text-xs text-[#8E9BB8] mt-1">
            Pull leads straight from your Google Sheets without re-entering data.
          </p>
        </div>
      </div>

      {/* Live Google Sheet Connector Bar */}
      <div className="bento-card p-4 flex flex-wrap items-center gap-3">
        <FileSpreadsheet className="w-4 h-4 text-[#60A5FA] shrink-0" />
        <input
          value={sheetUrl}
          onChange={(e) => setSheetUrl(e.target.value)}
          placeholder="Paste Google Sheet URL..."
          className="flex-1 min-w-[220px] bg-[#060813] border border-[#3B6EFF]/25 rounded-xl px-3 py-2 text-xs text-white placeholder-[#7C88A6] focus:outline-none focus:border-[#3B6EFF]"
        />
        <button
          onClick={loadTabs}
          disabled={syncing}
          className="px-3 py-2 rounded-xl bg-[#141D36] border border-[#3B6EFF]/30 text-xs text-[#60A5FA] hover:bg-[#1B2747] transition"
        >
          Load Tabs
        </button>
        <select
          value={selectedTab}
          onChange={(e) => setSelectedTab(e.target.value)}
          className="bg-[#060813] border border-[#3B6EFF]/25 rounded-xl px-3 py-2 text-xs text-white"
        >
          {tabs.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <button
          onClick={syncSheetTab}
          disabled={syncing}
          className="px-4 py-2 rounded-xl bg-[#3B6EFF] text-white text-xs font-semibold hover:bg-[#2E5CE6] flex items-center gap-1.5 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
          Sync Sheet
        </button>
      </div>

      {/* 4 Colored Top-Strip KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bento-card overflow-hidden">
          <div className="bg-[#3B6EFF] text-white px-4 py-2 text-xs font-semibold">
            Sheet Leads (Synced)
          </div>
          <div className="p-4 flex items-center gap-3">
            <span className="text-3xl font-bold font-mono-num text-white">
              {leads.length}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#162447] text-[#60A5FA] text-[10px] font-semibold">
              {selectedTab}
            </span>
          </div>
        </div>

        <div className="bento-card overflow-hidden">
          <div className="bg-[#F08A6C] text-[#0B1021] px-4 py-2 text-xs font-semibold">
            Callbacks Due
          </div>
          <div className="p-4 flex items-center gap-3">
            <span className="text-3xl font-bold font-mono-num text-white">
              {leads.filter((l) => l.statusLabel === "callback").length}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#3B1B1D] text-[#F87171] text-[10px] font-semibold">
              Follow up
            </span>
          </div>
        </div>

        <div className="bento-card overflow-hidden">
          <div className="bg-[#FCD97B] text-[#0B1021] px-4 py-2 text-xs font-semibold">
            Calls Booked
          </div>
          <div className="p-4 flex items-center gap-3">
            <span className="text-3xl font-bold font-mono-num text-white">
              {leads.filter((l) => l.statusLabel === "booked").length}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#193524] text-[#4ADE80] text-[10px] font-semibold">
              Google Cal
            </span>
          </div>
        </div>

        <div className="bento-card overflow-hidden">
          <div className="bg-[#6EE7A0] text-[#0B1021] px-4 py-2 text-xs font-semibold">
            Mobile Verified
          </div>
          <div className="p-4 flex items-center gap-3">
            <span className="text-3xl font-bold font-mono-num text-white">
              {leads.filter((l) => l.phoneType === "MOBILE_WHATSAPP").length}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#193524] text-[#4ADE80] text-[10px] font-semibold">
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
              className={
                smartView === key
                  ? "px-3 py-1.5 rounded-full bg-[#3B6EFF] text-white text-xs font-medium"
                  : "px-3 py-1.5 rounded-full bg-[#0E1426] border border-[#3B6EFF]/20 text-[#A1AEC9] text-xs hover:text-white"
              }
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#7C88A6] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter leads..."
              className="bg-[#0E1426] border border-[#3B6EFF]/20 rounded-xl pl-8 pr-3.5 py-2 text-xs text-white placeholder-[#7C88A6] w-48 focus:outline-none focus:border-[#3B6EFF]"
            />
          </div>
          <button
            onClick={() => setSelectedLead(leads[0] ?? null)}
            className="px-4 py-2 rounded-xl bg-white text-[#0B1021] text-xs font-semibold hover:bg-[#E2E8F0] flex items-center gap-1.5"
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
            <tr className="border-b border-[#3B6EFF]/15 text-[#7C88A6] uppercase tracking-wider text-[10px]">
              <th className="py-3.5 px-4">Company & Row</th>
              <th className="py-3.5 px-4">Owner / Phone</th>
              <th className="py-3.5 px-4">Service Pitch</th>
              <th className="py-3.5 px-4">Custom Price</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4">1-Click Cold Call</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#3B6EFF]/10">
            {filtered.map((lead) => (
              <tr
                key={lead.id}
                onClick={() => setSelectedLead(lead)}
                className="hover:bg-[#141D36]/70 transition cursor-pointer"
              >
                <td className="py-3.5 px-4">
                  <div className="font-medium text-white">
                    {lead.companyName}
                  </div>
                  <div className="text-[11px] text-[#7C88A6]">
                    {lead.sheetTab} · Row {lead.sheetRow}
                  </div>
                </td>
                <td className="py-3.5 px-4">
                  <div className="text-[#D4DCF0]">{lead.ownerName}</div>
                  <div className="text-[11px] text-[#7C88A6] font-mono-num">
                    {lead.phone}
                  </div>
                </td>
                <td className="py-3.5 px-4 text-[#A1AEC9]">
                  {lead.servicePitch}
                </td>
                <td className="py-3.5 px-4 font-mono-num text-white">
                  £{lead.customMrr.toLocaleString()}/mo
                </td>
                <td className="py-3.5 px-4">
                  <span
                    className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-medium ${STATUS_STYLE[lead.statusLabel]}`}
                  >
                    {lead.statusLabel}
                  </span>
                </td>
                <td
                  className="py-3.5 px-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    {lead.phone && lead.phone !== "Not listed" ? (
                      <a
                        href={`tel:${lead.phone.replace(/\s+/g, "")}`}
                        className="px-2.5 py-1 rounded-lg bg-[#141D36] text-[#D4DCF0] hover:text-white flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3 text-[#60A5FA]" />
                        Call
                      </a>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-[#141D36]/50 text-[#52525B] flex items-center gap-1 cursor-not-allowed">
                        <Phone className="w-3 h-3" />
                        No #
                      </span>
                    )}
                    <button
                      onClick={() => handleCallOutcome(lead, "Callback")}
                      className="px-2.5 py-1 rounded-lg bg-[#090D1C] border border-[#3B6EFF]/25 text-[#A1AEC9] hover:text-white"
                    >
                      Callback
                    </button>
                    <button
                      onClick={() => handleCallOutcome(lead, "Booked")}
                      className="px-2.5 py-1 rounded-lg bg-[#3B6EFF] text-white font-medium hover:bg-[#2E5CE6]"
                    >
                      Book Call
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <LeadDrawer
        lead={selectedLead}
        onClose={() => setSelectedLead(null)}
        onUpdateLead={(updated) => {
          updateLead(updated);
          setSelectedLead(updated);
        }}
        onNotify={notify}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-white text-[#0B1021] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
