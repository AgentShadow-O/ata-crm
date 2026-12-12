"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
  loaded: boolean;
}

interface CrmContextValue {
  googleAuth: GoogleAuthState;
  refreshAuth: () => Promise<void>;
  refreshAll: () => Promise<void>;
  leads: LeadRecord[];
  setLeads: React.Dispatch<React.SetStateAction<LeadRecord[]>>;
  updateLead: (updated: LeadRecord, note?: string) => Promise<void>;
  saveSyncedLeads: (newLeads: LeadRecord[], spreadsheetId?: string) => Promise<void>;
  clients: ClientOnboardingRecord[];
  toggleOnboardingTask: (clientId: string, taskId: string) => Promise<void>;
  services: ServiceItem[];
  addService: (name: string, description: string) => Promise<{ ok: boolean; error?: string }>;
  sheetUrl: string;
  setSheetUrl: (url: string) => void;
  tabs: string[];
  setTabs: React.Dispatch<React.SetStateAction<string[]>>;
  tabsLoaded: boolean;
  setTabsLoaded: (v: boolean) => void;
  selectedTab: string;
  setSelectedTab: (tab: string) => void;
}

const CrmContext = createContext<CrmContextValue | null>(null);

const DEFAULT_TABS = [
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
];

export function CrmProvider({ children }: { children: React.ReactNode }) {
  const [googleAuth, setGoogleAuth] = useState<GoogleAuthState>({
    configured: false,
    connected: false,
    email: null,
    loaded: false,
  });
  const [leads, setLeads] = useState<LeadRecord[]>(INITIAL_LEADS);
  const [clients, setClients] =
    useState<ClientOnboardingRecord[]>(INITIAL_CLIENTS);
  const [services, setServices] = useState<ServiceItem[]>(DEFAULT_SERVICES);
  const [sheetUrl, setSheetUrl] = useState(DEFAULT_SHEET_URL);
  const [tabs, setTabs] = useState<string[]>(DEFAULT_TABS);
  const [tabsLoaded, setTabsLoaded] = useState(false);
  const [selectedTab, setSelectedTab] = useState("Manchester");

  // Always-fresh mirror of `clients` so async handlers never read stale state.
  const clientsRef = useRef(clients);
  clientsRef.current = clients;

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/status", { cache: "no-store" });
      const data = await res.json();
      setGoogleAuth({
        configured: Boolean(data.configured),
        connected: Boolean(data.connected),
        email: data.email ?? null,
        loaded: true,
      });
    } catch {
      setGoogleAuth((prev) => ({ ...prev, loaded: true }));
    }
  }, []);

  const loadBootstrap = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch("/api/crm/bootstrap", {
        cache: "no-store",
        signal,
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.services?.length) setServices(data.services);
      if (data.leads?.length) setLeads(data.leads);
      if (Array.isArray(data.clients)) setClients(data.clients);
    } catch {
      // keep local/demo state
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshAuth(), loadBootstrap()]);
  }, [refreshAuth, loadBootstrap]);

  useEffect(() => {
    const controller = new AbortController();
    refreshAuth();
    loadBootstrap(controller.signal);

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        refreshAll();
      }
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshAll();
      }
    }, 8000);

    return () => {
      controller.abort();
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      clearInterval(poll);
    };
  }, [refreshAuth, loadBootstrap, refreshAll]);

  const updateLead = useCallback(
    async (updated: LeadRecord, note?: string) => {
      setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));

      // Optimistically reflect Won -> Onboarding or stage revert immediately
      if (updated.stage === "CLOSED_WON") {
        const exists = clientsRef.current.some(
          (c) => c.companyName.toLowerCase() === updated.companyName.toLowerCase()
        );
        if (!exists) {
          const steps = services[0]?.onboardingSteps?.length
            ? services[0].onboardingSteps
            : ["Kickoff call booked", "Access collected", "Live"];
          const optimisticClient: ClientOnboardingRecord = {
            id: `opt-${updated.id}`,
            companyName: updated.companyName,
            ownerName: updated.ownerName,
            areaCity: updated.areaCity,
            services: [updated.servicePitch || "Local SEO, AEO & GEO"],
            monthlyRetainer: updated.customMrr,
            setupFee: updated.customSetupFee,
            status: "ONBOARDING",
            dayCount: 1,
            targetDays: 60,
            aiReceptionistActive: false,
            tasks: steps.map((title, idx) => ({
              id: `opt-task-${updated.id}-${idx}`,
              title,
              completed: false,
            })),
          };
          setClients((prev) => [optimisticClient, ...prev]);
        }
      } else {
        setClients((prev) =>
          prev.filter(
            (c) => c.companyName.toLowerCase() !== updated.companyName.toLowerCase()
          )
        );
      }

      try {
        const res = await fetch("/api/crm/leads", {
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
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data.client) {
            setClients((prev) => [
              data.client,
              ...prev.filter(
                (c) =>
                  c.id !== data.client.id &&
                  c.companyName.toLowerCase() !==
                    data.client.companyName.toLowerCase()
              ),
            ]);
          } else {
            await loadBootstrap();
          }
        }
      } catch {
        // local state already updated
      }
    },
    [loadBootstrap, services]
  );

  const saveSyncedLeads = useCallback(
    async (newLeads: LeadRecord[], spreadsheetId?: string) => {
      // Show rows instantly; persist + swap to DB-backed ids in the background.
      setLeads(newLeads);
      try {
        const res = await fetch("/api/crm/leads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ leads: newLeads, spreadsheetId }),
        });
        if (res.ok) await loadBootstrap();
      } catch {
        // offline / no DB: keep the in-memory rows
      }
    },
    [loadBootstrap]
  );

  const toggleOnboardingTask = useCallback(
    async (clientId: string, taskId: string) => {
      const client = clientsRef.current.find((c) => c.id === clientId);
      const task = client?.tasks.find((t) => t.id === taskId);
      if (!task) return;
      const nextCompleted = !task.completed;

      const apply = (value: boolean) =>
        setClients((prev) =>
          prev.map((c) =>
            c.id !== clientId
              ? c
              : {
                  ...c,
                  tasks: c.tasks.map((t) =>
                    t.id === taskId ? { ...t, completed: value } : t
                  ),
                }
          )
        );

      apply(nextCompleted);
      try {
        const res = await fetch("/api/crm/onboarding", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ taskId, completed: nextCompleted }),
        });
        // Demo (non-persisted) tasks have no DB row; keep the local toggle.
        if (!res.ok && res.status >= 500) return;
      } catch {
        // keep local toggle
      }
    },
    []
  );

  const addService = useCallback(
    async (name: string, description: string) => {
      const cleanName = name.trim();
      const slug =
        cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
        `svc-${Date.now()}`;
      const temp: ServiceItem = {
        id: `svc-${Date.now()}`,
        name: cleanName,
        slug,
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
          body: JSON.stringify({ name: cleanName, description }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.service?.id) {
          setServices((prev) =>
            prev.map((s) =>
              s.id === temp.id ? { ...temp, id: data.service.id } : s
            )
          );
          return { ok: true };
        }
        // Server refused (e.g. duplicate name): roll back the optimistic row.
        setServices((prev) => prev.filter((s) => s.id !== temp.id));
        return { ok: false, error: data.error || "Could not save service" };
      } catch {
        // No server/DB reachable: keep the local service for this session.
        return { ok: true };
      }
    },
    []
  );

  const value = useMemo<CrmContextValue>(
    () => ({
      googleAuth,
      refreshAuth,
      refreshAll,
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
      tabsLoaded,
      setTabsLoaded,
      selectedTab,
      setSelectedTab,
    }),
    [
      googleAuth,
      refreshAuth,
      refreshAll,
      leads,
      updateLead,
      saveSyncedLeads,
      clients,
      toggleOnboardingTask,
      services,
      addService,
      sheetUrl,
      tabs,
      tabsLoaded,
      selectedTab,
    ]
  );

  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>;
}

export function useCrm() {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error("useCrm must be used inside CrmProvider");
  return ctx;
}
