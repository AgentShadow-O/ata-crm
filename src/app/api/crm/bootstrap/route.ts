import { NextResponse } from "next/server";
import { db, must, toClientDto, CLIENT_SELECT, type ClientWithRelations, type CompanyRow, type ContactRow, type DealRow, type ServiceRow } from "@/lib/supabase";
import { DEFAULT_SERVICES, LeadRecord } from "@/lib/demo-data";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { activeSheetFilter, loadActiveSheetId, loadSettings } from "@/lib/settings-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sb = db();
    const settings = await loadSettings();
    // Leads from any other sheet (e.g. the old HVAC list) stay in the database but are not shown.
    const activeSheet = await loadActiveSheetId(settings);
    let companyQuery = sb.from("Company").select("*, contacts:Contact(*), deals:Deal(*)");
    if (activeSheet) companyQuery = companyQuery.or(activeSheetFilter(activeSheet));
    const [servicesRes, companiesRes, wonRes] = await Promise.all([
      sb.from("Service").select("*").order("createdAt", { ascending: true }),
      companyQuery
        .order("updatedAt", { ascending: false })
        .order("createdAt", { ascending: true, referencedTable: "Contact" })
        .order("createdAt", { ascending: true, referencedTable: "Deal" })
        .limit(1000),
      sb.from("Deal").select("companyId").eq("stage", "CLOSED_WON"),
    ]);
    const dbServices = must(servicesRes) as ServiceRow[];
    const dbCompanies = must(companiesRes) as (CompanyRow & { contacts: ContactRow[]; deals: DealRow[] })[];
    const wonIds = [...new Set((must(wonRes) as { companyId: string }[]).map((d) => d.companyId))];
    const dbClients = wonIds.length
      ? (must(
          await sb.from("ClientProfile").select(CLIENT_SELECT).in("companyId", wonIds).order("createdAt", { ascending: false })
        ) as ClientWithRelations[])
      : [];

    const services =
      dbServices.length > 0
        ? dbServices.map((s) => ({
            id: s.id,
            name: s.name,
            slug: s.slug,
            description: s.description ?? "",
            defaultBillingType: (s.defaultBillingType as "MONTHLY" | "ONE_TIME" | "HYBRID") || "MONTHLY",
            isActive: s.isActive,
            onboardingSteps: s.onboardingSteps,
          }))
        : DEFAULT_SERVICES;

    // The sheet's "list" tab is an index of cities that was once imported as leads.
    const businesses = dbCompanies.filter((c) => c.sheetTabName?.toLowerCase() !== "list");

    const leads: LeadRecord[] = businesses.map((c) => {
      const contact = c.contacts[0];
      const deal = c.deals[0];
      const stage = (deal?.stage as LeadRecord["stage"]) || "SHEET_LEAD";
      const statusLabel: LeadRecord["statusLabel"] =
        stage === "CALL_BOOKED"
          ? "booked"
          : stage === "ATTEMPTING" || stage === "CONNECTED" || stage === "PROPOSAL"
            ? "callback"
            : stage === "CLOSED_WON"
              ? "onboarding"
              : "sheet lead";
      return {
        id: c.id,
        companyName: c.name,
        ownerName: contact?.fullName || "Owner / Director",
        areaCity: c.areaCity || "",
        phone: contact?.phone || "Not listed",
        phoneType:
          (contact?.phoneType as LeadRecord["phoneType"]) || "UNKNOWN",
        website: c.website || "",
        competitorName: c.competitorName || "",
        keyword: c.keyword || "",
        servicePitch: deal?.title || "Local SEO, AEO & GEO",
        customMrr: deal?.customMrr ?? 0,
        customSetupFee: deal?.customSetupFee ?? 0,
        stage,
        statusLabel,
        nextCallDate: deal?.nextActionDate
          ? new Date(deal.nextActionDate).toLocaleDateString("en-GB")
          : "Today",
        nextActionAt: deal?.nextActionDate ? new Date(deal.nextActionDate).toISOString() : null,
        sheetTab: c.sheetTabName || "Manchester",
        sheetRow: c.sheetRowNumber || 1,
      };
    });

    const clients = dbClients.map(toClientDto);

    return NextResponse.json({ services, leads, clients, settings, persisted: true });
  } catch {
    return NextResponse.json({
      services: DEFAULT_SERVICES,
      leads: [],
      clients: [],
      settings: DEFAULT_SETTINGS,
      persisted: false,
    });
  }
}
