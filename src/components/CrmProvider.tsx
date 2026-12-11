"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  ClientOnboardingRecord,
  DEFAULT_SERVICES,
  INITIAL_CLIENTS,
  INITIAL_LEADS,
  LeadRecord,
  ServiceItem,
} from "@/lib/demo-data";

export const DEFAULT_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1GkKKKrl_nS70MdiEmxyA2uTx30_P6V-0G5T7uh2ZXlU/edit";

interface GoogleAuthState {
  configured: boolean;
  connected: boolean;
  email: string | null;
}

interface CrmContextValue {
  googleAuth: GoogleAuthState;
  refreshAuth: () => Promise<void>;
  leads: LeadRecord[];
  setLeads: React.Dispatch<React.SetStateAction<LeadRecord[]>>;
  updateLead: (updated: LeadRecord, note?: string) => Promise<void>;
  saveSyncedLeads: (newLeads: LeadRecord[], spreadsheetId?: string) => Promise<void>;
  clients: ClientOnboardingRecord[];
  toggleOnboardingTask: (clientId: string, taskId: string) => Promise<void>;
  services: ServiceItem[];
  addService: (name: string, description: string) => Promise<void>;
  sheetUrl: string;
  setSheetUrl: (url: string) => void;
  tabs: string[];
  setTabs: React.Dispatch<React.SetStateAction<string[]>>;
  selectedTab: string;
  setSelectedTab: (tab: string) => void;
}

const CrmContext = createContext<CrmContextValue | null>(null);

export function CrmProvider({ children }: { children: React.ReactNode }) {
  const [googleAuth, setGoogleAuth] = useState<GoogleAuthState>({
    configured: false,
    connected: false,
    email: null,
  });
  const [leads, setLeads] = useState<LeadRecord[]>(INITIAL_LEADS);
  const [clients, setClients] =
    useState<ClientOnboardingRecord[]>(INITIAL_CLIENTS);
  const [services, setServices] = useState<ServiceItem[]>(DEFAULT_SERVICES);
  const [sheetUrl, setSheetUrl] = useState(DEFAULT_SHEET_URL);
  const [tabs, setTabs] = useState<string[]>([
    "Manchester",
    "Salford",
    "Stockport",
    "Bolton",
    "Rochdale",
    "Bury",
    "Oldham",
    "Wigan",
    "Trafford",
    "Birmingham",
  ]);
  const [selectedTab, setSelectedTab] = useState("Manchester");

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/status", { cache: "no-store" });
      const data = await res.json();
      setGoogleAuth({
        configured: Boolean(data.configured),
        connected: Boolean(data.connected),
        email: data.email ?? null,
      });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshAuth();
    fetch("/api/crm/bootstrap", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (data.services?.length) setServices(data.services);
        if (data.leads?.length) setLeads(data.leads);
        if (data.clients?.length) setClients(data.clients);
      })
      .catch(() => {});
  }, [refreshAuth]);

  const updateLead = useCallback(
    async (updated: LeadRecord, note?: string) => {
      setLeads((prev) =>
        prev.map((l) => (l.id === updated.id ? updated : l))
      );
      try {
        await fetch("/api/crm/leads", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            companyId: updated.id,
            stage: updated.stage,
            servicePitch: updated.servicePitch,
            customMrr: updated.customMrr,
            note,
          }),
        });
      } catch {
        // local state already updated
      }
    },
    []
  );

  const saveSyncedLeads = useCallback(
    async (newLeads: LeadRecord[], spreadsheetId?: string) => {
      setLeads(newLeads);
      // Persist in background so the UI updates immediately without blocking
      fetch("/api/crm/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leads: newLeads, spreadsheetId }),
      }).catch(() => {});
    },
    []
  );

  const toggleOnboardingTask = useCallback(
    async (clientId: string, taskId: string) => {
      let nextCompleted = false;
      setClients((prev) =>
        prev.map((c) => {
          if (c.id !== clientId) return c;
          return {
            ...c,
            tasks: c.tasks.map((t) => {
              if (t.id !== taskId) return t;
              nextCompleted = !t.completed;
              return { ...t, completed: nextCompleted };
            }),
          };
        })
      );
      try {
        await fetch("/api/crm/onboarding", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ taskId, completed: nextCompleted }),
        });
      } catch {
        // ignore
      }
    },
    []
  );

  const addService = useCallback(async (name: string, description: string) => {
    const temp: ServiceItem = {
      id: `svc-${Date.now()}`,
      name: name.trim(),
      slug: name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      description: description.trim() || "Custom ATA Consulting service.",
      defaultBillingType: "MONTHLY",
      isActive: true,
      onboardingSteps: ["Kickoff call booked", "Access collected", "Live"],
    };
    setServices((prev) => [...prev, temp]);
    try {
      const res = await fetch("/api/crm/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.service?.id) {
          setServices((prev) =>
            prev.map((s) => (s.id === temp.id ? { ...temp, id: data.service.id } : s))
          );
        }
      }
    } catch {
      // ignore
    }
  }, []);

  return (
    <CrmContext.Provider
      value={{
        googleAuth,
        refreshAuth,
        leads,
        setLeads,
        updateLead,
        saveSyncedLeads,
        clients,
        toggleOnboardingTask,
        services,
        addService,
        sheetUrl,
        setSheetUrl,
        tabs,
        setTabs,
        selectedTab,
        setSelectedTab,
      }}
    >
      {children}
    </CrmContext.Provider>
  );
}

export function useCrm() {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error("useCrm must be used inside CrmProvider");
  return ctx;
}
