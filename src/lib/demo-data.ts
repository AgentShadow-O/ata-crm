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
  sheetTab: string;
  sheetRow: number;
}

export interface ClientOnboardingRecord {
  id: string;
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

export const INITIAL_LEADS: LeadRecord[] = [
  {
    id: "lead-1",
    companyName: "Manchester HAVC Ltd",
    ownerName: "Mahmut Karakurt",
    areaCity: "Stockport / Manchester",
    phone: "+44 7944 560 140",
    phoneType: "MOBILE_WHATSAPP",
    website: "https://manchesterhavcltd.co.uk",
    competitorName: "Ultra Cooling Ltd",
    keyword: "air conditioning Stockport",
    servicePitch: "Local SEO, AEO & GEO",
    customMrr: 1250,
    customSetupFee: 500,
    stage: "CALL_BOOKED",
    statusLabel: "booked",
    nextCallDate: "10.12.2026",
    sheetTab: "Manchester",
    sheetRow: 12,
  },
  {
    id: "lead-2",
    companyName: "Kool It Services Ltd",
    ownerName: "Operations Director",
    areaCity: "Manchester",
    phone: "+44 7843 972 770",
    phoneType: "MOBILE_WHATSAPP",
    website: "https://koolit.co.uk",
    competitorName: "K2 Heating & Cooling",
    keyword: "air conditioning Manchester",
    servicePitch: "AI Receptionist Upsell",
    customMrr: 650,
    customSetupFee: 400,
    stage: "CLOSED_WON",
    statusLabel: "top 3 hit",
    nextCallDate: "11.12.2026",
    sheetTab: "Manchester",
    sheetRow: 4,
  },
  {
    id: "lead-3",
    companyName: "Domestic Air Conditioning",
    ownerName: "Ryan James Unwin",
    areaCity: "Stockport",
    phone: "+44 161 706 1035",
    phoneType: "LANDLINE",
    website: "https://domesticair.co.uk",
    competitorName: "K2 Heating and Cooling Solutions Ltd",
    keyword: "AC installation Stockport",
    servicePitch: "Local SEO, AEO & GEO",
    customMrr: 1200,
    customSetupFee: 750,
    stage: "CLOSED_WON",
    statusLabel: "onboarding",
    nextCallDate: "10.12.2026",
    sheetTab: "Manchester",
    sheetRow: 8,
  },
  {
    id: "lead-4",
    companyName: "Airflow & Fire Compliance UK",
    ownerName: "Craig Jason Duncan",
    areaCity: "Bolton / Manchester",
    phone: "+44 7751 135 677",
    phoneType: "MOBILE_WHATSAPP",
    website: "https://airflowandfirecompliance.co.uk",
    competitorName: "K2 Heating and Cooling Solutions Ltd",
    keyword: "commercial HVAC Bolton",
    servicePitch: "Local SEO, AEO & GEO",
    customMrr: 1800,
    customSetupFee: 600,
    stage: "PROPOSAL",
    statusLabel: "callback",
    nextCallDate: "11.12.2026",
    sheetTab: "Manchester",
    sheetRow: 52,
  },
  {
    id: "lead-5",
    companyName: "Controlled Cooling LTD",
    ownerName: "Director",
    areaCity: "Manchester",
    phone: "+44 7966 370 002",
    phoneType: "MOBILE_WHATSAPP",
    website: "https://controlledcooling.co.uk",
    competitorName: "Kool It Services Ltd",
    keyword: "commercial refrigeration Manchester",
    servicePitch: "Local SEO, AEO & GEO",
    customMrr: 1100,
    customSetupFee: 500,
    stage: "SHEET_LEAD",
    statusLabel: "sheet lead",
    nextCallDate: "10.12.2026",
    sheetTab: "Manchester",
    sheetRow: 48,
  },
];

export const INITIAL_CLIENTS: ClientOnboardingRecord[] = [
  {
    id: "cli-1",
    companyName: "Kool It Services Ltd",
    ownerName: "Operations Director",
    areaCity: "Manchester",
    services: ["Local SEO, AEO & GEO"],
    monthlyRetainer: 1400,
    setupFee: 500,
    status: "UPSELL_READY",
    dayCount: 58,
    targetDays: 60,
    aiReceptionistActive: false,
    tasks: [
      { id: "t1", title: "GBP Manager Access Granted", completed: true },
      { id: "t2", title: "Website CMS & Schema Deployed", completed: true },
      { id: "t3", title: "Hit Top 3 on Google Maps (#2)", completed: true },
      { id: "t4", title: "Pitch AI Receptionist (Day 60)", completed: false },
    ],
  },
  {
    id: "cli-2",
    companyName: "Domestic Air Conditioning",
    ownerName: "Ryan James Unwin",
    areaCity: "Stockport",
    services: ["Local SEO, AEO & GEO"],
    monthlyRetainer: 1200,
    setupFee: 750,
    status: "ONBOARDING",
    dayCount: 4,
    targetDays: 60,
    aiReceptionistActive: false,
    tasks: [
      { id: "t5", title: "Kickoff Call Completed", completed: true },
      { id: "t6", title: "GBP Manager Access Granted", completed: true },
      { id: "t7", title: "Website CMS Login Received", completed: false },
      { id: "t8", title: "AEO / GEO Entity Pages Published", completed: false },
    ],
  },
  {
    id: "cli-3",
    companyName: "Ultra Cooling Ltd",
    ownerName: "Managing Director",
    areaCity: "Manchester",
    services: ["Local SEO, AEO & GEO", "AI Automation — AI Receptionist"],
    monthlyRetainer: 2150,
    setupFee: 900,
    status: "TOP_3_ACHIEVED",
    dayCount: 74,
    targetDays: 60,
    aiReceptionistActive: true,
    tasks: [
      { id: "t9", title: "Top 3 Achieved (#1 Stockport)", completed: true },
      { id: "t10", title: "AI Receptionist Call Forwarding Live", completed: true },
      { id: "t11", title: "Calendar Auto-Booking Active", completed: true },
    ],
  },
];

export const TODAY_CALENDAR_CALLS: CalendarCallItem[] = [
  {
    id: "cal-1",
    time: "10:30 AM",
    title: "Discovery Call — Manchester HAVC Ltd",
    companyName: "Mahmut Karakurt · Stockport",
    eventType: "DISCOVERY",
    meetLink: "https://meet.google.com/ata-demo-1030",
  },
  {
    id: "cal-2",
    time: "02:00 PM",
    title: "Onboarding Kickoff — Domestic Air Conditioning",
    companyName: "Ryan Unwin · GBP & CMS Access",
    eventType: "ONBOARDING",
    meetLink: "https://meet.google.com/ata-onb-1400",
  },
  {
    id: "cal-3",
    time: "04:15 PM",
    title: "Day-60 AI Receptionist Pitch — Kool It Services",
    companyName: "Hit #2 Maps · Ready for AI Call Handling",
    eventType: "AI_UPSELL",
    meetLink: "https://meet.google.com/ata-upsell-1615",
  },
];
