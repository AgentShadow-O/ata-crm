import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase client. Every database read/write in this app goes through
 * the Next.js API routes, so this uses the SECRET key (service_role). Row level
 * security is on with no policies, which means the publishable key can't touch
 * the data - never expose the secret key to the browser (no NEXT_PUBLIC_ prefix).
 */
const globalForSupabase = globalThis as unknown as { supabase?: SupabaseClient };

export function db(): SupabaseClient {
  if (globalForSupabase.supabase) return globalForSupabase.supabase;

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase is not configured: set SUPABASE_URL and SUPABASE_SECRET_KEY (server-side only)."
    );
  }

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Next.js caches fetch() in route handlers; the CRM must always read live data.
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
  if (process.env.NODE_ENV !== "production") globalForSupabase.supabase = client;
  return client;
}

/** supabase-js returns { data, error } instead of throwing; this throws so route try/catch blocks work. */
export function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/** Same, for calls that return nothing we need. */
export function check(res: { error: { message: string } | null }): void {
  if (res.error) throw new Error(res.error.message);
}

// ── Row shapes (column names are exactly the Postgres columns) ──
export interface ServiceRow {
  id: string; name: string; slug: string; description: string | null;
  defaultBillingType: string; isActive: boolean; onboardingSteps: string[]; createdAt: string;
}
export interface ContactRow {
  id: string; companyId: string; fullName: string; phone: string | null; phoneType: string;
}
export interface DealRow {
  id: string; companyId: string; title: string; stage: string; customSetupFee: number; customMrr: number;
  nextActionDate: string | null; closedAt: string | null;
}
export interface CompanyRow {
  id: string; name: string; areaCity: string | null; website: string | null; competitorName: string | null;
  keyword: string | null; sheetTabName: string | null; sheetRowNumber: number | null;
}
export interface OnboardingTaskRow { id: string; title: string; completed: boolean }
export interface ClientProfileRow {
  id: string; companyId: string; status: string; startDate: string; aiReceptionistActive: boolean; monthlyRetainer: number;
}
export type ClientWithRelations = ClientProfileRow & {
  company: CompanyRow & { contacts: ContactRow[] };
  tasks: OnboardingTaskRow[];
};

export const CLIENT_SELECT =
  "*, company:Company(*, contacts:Contact(*)), tasks:OnboardingTask(*)";

/** The camelCase client the UI expects. */
export function toClientDto(cp: ClientWithRelations) {
  const dayCount = Math.max(1, Math.ceil((Date.now() - new Date(cp.startDate).getTime()) / 86_400_000));
  const contacts = [...(cp.company.contacts ?? [])];
  return {
    id: cp.id,
    companyId: cp.companyId,
    city: cp.company.sheetTabName || "",
    companyName: cp.company.name,
    ownerName: contacts[0]?.fullName || "Owner",
    areaCity: cp.company.areaCity || "",
    services: ["Local SEO, AEO & GEO"],
    monthlyRetainer: cp.monthlyRetainer,
    setupFee: 500,
    status:
      dayCount >= 60 && !cp.aiReceptionistActive
        ? "UPSELL_READY"
        : (cp.status as "ONBOARDING" | "SPRINT_60_DAY" | "TOP_3_ACHIEVED" | "UPSELL_READY") || "ONBOARDING",
    dayCount,
    targetDays: 60,
    aiReceptionistActive: cp.aiReceptionistActive,
    tasks: [...(cp.tasks ?? [])].map((t) => ({ id: t.id, title: t.title, completed: t.completed })),
  };
}
