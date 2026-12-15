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
  LeadRecord,
  ServiceItem,
} from "@/lib/demo-data";
import { applyOutcome, CALL_OUTCOMES, CallOutcome, endsFollowUp, sameTab } from "@/lib/leads";
import { Toast } from "@/components/ui";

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
  /** False until the first database load has finished. */
  leadsLoaded: boolean;
  /** Resolves false (after reverting and telling the user) when the save fails. */
  updateLead: (updated: LeadRecord, note?: string, opts?: { outcome?: CallOutcome }) => Promise<boolean>;
  /**
   * Saves a call outcome, then writes it back to the Google Sheet in the
   * background; onSheet receives the message to show once that settles.
   */
  logCallOutcome: (
    lead: LeadRecord,
    outcome: CallOutcome,
    opts?: { callbackDate?: string; note?: string; sheetDate?: string; onSheet?: (message: string) => void }
  ) => Promise<boolean>;
  saveSyncedLeads: (newLeads: LeadRecord[], spreadsheetId?: string) => Promise<boolean>;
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

const SELECTED_TAB_KEY = "ata-crm:selected-tab";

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
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [clients, setClients] = useState<ClientOnboardingRecord[]>([]);
  const [services, setServices] = useState<ServiceItem[]>(DEFAULT_SERVICES);
  const [sheetUrl, setSheetUrl] = useState(DEFAULT_SHEET_URL);
  const [tabs, setTabs] = useState<string[]>(DEFAULT_TABS);
  const [tabsLoaded, setTabsLoaded] = useState(false);
  const [selectedTab, setSelectedTabState] = useState("Manchester");
  // Remember the chosen location across reloads.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(SELECTED_TAB_KEY);
      if (saved) setSelectedTabState(saved);
    } catch {
      // storage unavailable: keep the default
    }
  }, []);
  const setSelectedTab = useCallback((tab: string) => {
    setSelectedTabState(tab);
    try {
      localStorage.setItem(SELECTED_TAB_KEY, tab);
    } catch {
      // ignore
    }
  }, []);
  const [leadsLoaded, setLeadsLoaded] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Always-fresh mirror of `clients` so async handlers never read stale state.
  const clientsRef = useRef(clients);
  clientsRef.current = clients;
  const leadsRef = useRef(leads);
  leadsRef.current = leads;
  // A background refresh must never overwrite a local change it did not see:
  // `epoch` bumps whenever we change leads locally, `pendingSaves` counts saves still in flight.
  const epochRef = useRef(0);
  const pendingSavesRef = useRef(0);

  useEffect(() => {
    if (!saveError) return;
    const timer = setTimeout(() => setSaveError(null), 6000);
    return () => clearTimeout(timer);
  }, [saveError]);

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
    const epoch = epochRef.current;
    try {
      const res = await fetch("/api/crm/bootstrap", {
        cache: "no-store",
        signal,
      });
      if (!res.ok) return;
      const data = await res.json();
      // Stale: a local change started (or is still saving) after this request began.
      if (epoch !== epochRef.current || pendingSavesRef.current > 0) return;
      if (data.services?.length) setServices(data.services);
      if (data.leads?.length) setLeads(data.leads);
      if (Array.isArray(data.clients)) setClients(data.clients);
    } catch {
      // keep local/demo state
    } finally {
      if (!signal?.aborted) setLeadsLoaded(true);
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
    async (updated: LeadRecord, note?: string, opts?: { outcome?: CallOutcome }) => {
      const previous = leadsRef.current.find((l) => l.id === updated.id);
      const stageChanged = previous?.stage !== updated.stage;
      const next =
        stageChanged && !opts?.outcome && endsFollowUp(updated.stage)
          ? { ...updated, nextActionAt: null, nextCallDate: "Today" }
          : updated;
      const previousClients = clientsRef.current;
      epochRef.current++;
      leadsRef.current = leadsRef.current.map((l) => (l.id === next.id ? next : l));
      setLeads((prev) => prev.map((l) => (l.id === next.id ? next : l)));

      // Optimistically reflect Won -> Onboarding or stage revert immediately
      if (stageChanged && next.stage === "CLOSED_WON") {
        const exists = clientsRef.current.some(
          (c) => c.companyName.toLowerCase() === next.companyName.toLowerCase()
        );
        if (!exists) {
          const steps = services[0]?.onboardingSteps?.length
            ? services[0].onboardingSteps
            : ["Kickoff call booked", "Access collected", "Live"];
          const optimisticClient: ClientOnboardingRecord = {
            id: `opt-${next.id}`,
            companyName: next.companyName,
            ownerName: next.ownerName,
            areaCity: next.areaCity,
            services: [next.servicePitch || "Local SEO, AEO & GEO"],
            monthlyRetainer: next.customMrr,
            setupFee: next.customSetupFee,
            status: "ONBOARDING",
            dayCount: 1,
            targetDays: 60,
            aiReceptionistActive: false,
            tasks: steps.map((title, idx) => ({
              id: `opt-task-${next.id}-${idx}`,
              title,
              completed: false,
            })),
          };
          setClients((prev) => [optimisticClient, ...prev]);
        }
      } else if (stageChanged) {
        setClients((prev) =>
          prev.filter(
            (c) => c.companyName.toLowerCase() !== next.companyName.toLowerCase()
          )
        );
      }

      const fail = (message: string) => {
        // Leave the row alone if a fresh database load has already replaced it.
        if (previous) {
          setLeads((prev) => prev.map((l) => (l === next ? previous : l)));
        }
        if (stageChanged) setClients(previousClients);
        setSaveError(message);
        void loadBootstrap();
        return false;
      };

      // Send only what changed, so a note or price edit can never move a stage.
      const changed = (key: keyof LeadRecord) => !previous || previous[key] !== next[key];
      const sendDate =
        Boolean(opts?.outcome) ||
        Boolean(previous && (previous.nextActionAt ?? null) !== (next.nextActionAt ?? null));

      try {
        const res = await fetch("/api/crm/leads", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            companyId: next.id,
            stage: stageChanged ? next.stage : undefined,
            servicePitch: changed("servicePitch") ? next.servicePitch : undefined,
            customMrr: changed("customMrr") ? next.customMrr : undefined,
            nextActionAt: sendDate ? (next.nextActionAt ?? null) : undefined,
            outcome: opts?.outcome,
            note,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 409 && data.error) return fail(data.error);
        if (!res.ok) return fail(`Not saved: ${next.companyName}. Try again.`);
        if (data.persisted === false) {
          return fail(`Not saved: ${next.companyName} is not in the database yet. Try again shortly.`);
        }
        if (data.client) {
          setClients((prev) => [
            data.client,
            ...prev.filter(
              (c) =>
                c.id !== data.client.id &&
                c.companyName.toLowerCase() !== data.client.companyName.toLowerCase()
            ),
          ]);
        } else {
          void loadBootstrap();
        }
        return true;
      } catch {
        return fail(`Not saved: ${next.companyName}. Check your connection and try again.`);
      }
    },
    [loadBootstrap, services]
  );

  const logCallOutcome = useCallback(
    async (
      lead: LeadRecord,
      outcome: CallOutcome,
      opts: { callbackDate?: string; note?: string; sheetDate?: string; onSheet?: (message: string) => void } = {}
    ) => {
      const current = leadsRef.current.find((l) => l.id === lead.id) ?? lead;
      if (current.stage === "CLOSED_WON") {
        setSaveError("This lead is already a client, so a call outcome can't change its stage.");
        return false;
      }
      const next = applyOutcome(current, outcome, opts.callbackDate);
      if (!(await updateLead(next, opts.note, { outcome }))) return false;

      const { label, sheetLabel } = CALL_OUTCOMES.find((o) => o.value === outcome)!;
      // Rows 1-2 are headers, so anything lower than 3 is not a real lead row.
      if (next.sheetRow < 3) {
        opts.onSheet?.(`Saved: ${label}`);
        return true;
      }
      // Column AC: the meeting or callback date when there is one, otherwise the day of the call.
      const callDate = next.nextActionAt ? new Date(next.nextActionAt) : new Date();
      void fetch("/api/sheets/sync", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheetUrlOrId: sheetUrl || DEFAULT_SHEET_URL,
          tabName: next.sheetTab,
          rowNumber: next.sheetRow,
          outcome: sheetLabel,
          callDate: opts.sheetDate ?? callDate.toLocaleDateString("en-GB"),
        }),
      })
        .then((res) => res.ok)
        .catch(() => false)
        .then((ok) =>
          opts.onSheet?.(
            ok
              ? `Saved: ${label}. Sheet row ${next.sheetRow} updated.`
              : `Saved: ${label}. Google Sheet not updated.`
          )
        );
      return true;
    },
    [updateLead, sheetUrl]
  );

  const saveSyncedLeads = useCallback(
    async (newLeads: LeadRecord[], spreadsheetId?: string) => {
      // Show this tab's rows instantly (other tabs stay as they are); persist in the background.
      const tab = newLeads[0]?.sheetTab;
      epochRef.current++;
      pendingSavesRef.current++;
      setLeads((prev) => [...prev.filter((l) => !sameTab(l.sheetTab, tab)), ...newLeads]);
      let ok = false;
      try {
        const res = await fetch("/api/crm/leads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ leads: newLeads, spreadsheetId }),
        });
        ok = res.ok;
      } catch {
        // reported below
      } finally {
        pendingSavesRef.current--;
      }
      if (ok) {
        // Swap the temporary ids for the database ones.
        await loadBootstrap();
        return true;
      }
      setSaveError("Synced rows were not saved to the database. Sync again.");
      return false;
    },
    [loadBootstrap]
  );

  const toggleOnboardingTask = useCallback(
    async (clientId: string, taskId: string) => {
      const client = clientsRef.current.find((c) => c.id === clientId);
      const task = client?.tasks.find((t) => t.id === taskId);
      // Placeholder tasks of a just-won client have no database row yet.
      if (!task || taskId.startsWith("opt-")) return;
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
        if (!res.ok) throw new Error("save failed");
      } catch {
        apply(!nextCompleted);
        setSaveError("Checklist change was not saved. Try again.");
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
        setServices((prev) => prev.filter((s) => s.id !== temp.id));
        return { ok: false, error: "Could not save service" };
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
      leadsLoaded,
      updateLead,
      logCallOutcome,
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
      leadsLoaded,
      updateLead,
      logCallOutcome,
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

  return (
    <CrmContext.Provider value={value}>
      {children}
      <Toast message={saveError} tone="danger" />
    </CrmContext.Provider>
  );
}

export function useCrm() {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error("useCrm must be used inside CrmProvider");
  return ctx;
}
