export interface ServiceItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  defaultBillingType: "MONTHLY" | "ONE_TIME" | "HYBRID";
  isActive: boolean;
  onboardingSteps: string[];
}

export interface LeadRecord {
  id: string;
  companyName: string;
  ownerName: string;
  areaCity: string;
  phone: string;
  phoneType: "MOBILE_WHATSAPP" | "LANDLINE" | "FREEPHONE" | "UNKNOWN";
  website: string;
  competitorName: string;
  keyword: string;
  servicePitch: string;
  customMrr: number;
  customSetupFee: number;
  stage: "SHEET_LEAD" | "ATTEMPTING" | "CONNECTED" | "CALL_BOOKED" | "PROPOSAL" | "CLOSED_WON" | "CLOSED_LOST";
  statusLabel: "booked" | "callback" | "onboarding" | "top 3 hit" | "sheet lead";
  nextCallDate: string;
  nextActionAt?: string | null;
  sheetTab: string;
  sheetRow: number;
}

export interface ClientOnboardingRecord {
  id: string;
  /** The lead (company) this client came from; the same id the Leads and Pipeline tabs use. */
  companyId: string;
  /** Sheet tab the client came from. */
  city: string;
  companyName: string;
  ownerName: string;
  areaCity: string;
  services: string[];
  monthlyRetainer: number;
  setupFee: number;
  status: "ONBOARDING" | "SPRINT_60_DAY" | "TOP_3_ACHIEVED" | "UPSELL_READY";
  dayCount: number;
  targetDays: number;
  aiReceptionistActive: boolean;
  tasks: { id: string; title: string; completed: boolean }[];
}

export interface CalendarCallItem {
  id: string;
  time: string;
  title: string;
  companyName: string;
  eventType: "DISCOVERY" | "ONBOARDING" | "AI_UPSELL" | "FOLLOW_UP";
  meetLink: string;
}

export const DEFAULT_SERVICES: ServiceItem[] = [
  {
    id: "svc-local-seo",
    name: "Local SEO, AEO & GEO",
    slug: "local-seo-aeo-geo",
    description: "60-day sprint to rank local businesses in Google Top 3 + AI Answer Engines.",
    defaultBillingType: "HYBRID",
    isActive: true,
    onboardingSteps: [
      "Kickoff call booked on Google Calendar",
      "Google Business Profile (GBP) Manager access granted",
      "Website CMS & Analytics access granted",
      "Target keywords & service areas locked",
      "Baseline rank snapshot recorded (Day 1 of 60)",
    ],
  },
  {
    id: "svc-ai-receptionist",
    name: "AI Automation — AI Receptionist",
    slug: "ai-receptionist",
    description: "24/7 AI voice & call handling receptionist upsold once client hits Top 3.",
    defaultBillingType: "MONTHLY",
    isActive: true,
    onboardingSteps: [
      "Call forwarding & dedicated number configured",
      "Business hours, FAQs & pricing rules loaded",
      "Google Calendar booking rules connected",
      "Test call QA passed & live handoff",
    ],
  },
];

export const INITIAL_LEADS: LeadRecord[] = [];

export const INITIAL_CLIENTS: ClientOnboardingRecord[] = [];

export const TODAY_CALENDAR_CALLS: CalendarCallItem[] = [];
