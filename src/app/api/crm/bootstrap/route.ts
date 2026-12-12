import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_SERVICES,
  INITIAL_CLIENTS,
  INITIAL_LEADS,
  LeadRecord,
} from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [dbServices, dbCompanies, dbClients] = await Promise.all([
      prisma.service.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.company.findMany({
        include: { contacts: true, deals: true },
        orderBy: { updatedAt: "desc" },
        take: 1000,
      }),
      prisma.clientProfile.findMany({
        where: { company: { deals: { some: { stage: "CLOSED_WON" } } } },
        include: { company: { include: { contacts: true } }, tasks: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);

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

    const leads: LeadRecord[] =
      dbCompanies.length > 0
        ? dbCompanies.map((c) => {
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
              areaCity: c.areaCity || "Manchester",
              phone: contact?.phone || "Not listed",
              phoneType:
                (contact?.phoneType as LeadRecord["phoneType"]) || "UNKNOWN",
              website: c.website || "",
              competitorName: c.competitorName || "",
              keyword: c.keyword || "",
              servicePitch: deal?.title || "Local SEO, AEO & GEO",
              customMrr: deal?.customMrr ?? 1200,
              customSetupFee: deal?.customSetupFee ?? 500,
              stage,
              statusLabel,
              nextCallDate: deal?.nextActionDate
                ? deal.nextActionDate.toLocaleDateString("en-GB")
                : "Today",
              sheetTab: c.sheetTabName || "Manchester",
              sheetRow: c.sheetRowNumber || 1,
            };
          })
        : INITIAL_LEADS;

    const clients =
      dbCompanies.length > 0 || dbClients.length > 0
        ? dbClients.map((cp) => ({
            id: cp.id,
            companyName: cp.company.name,
            ownerName: cp.company.contacts[0]?.fullName || "Owner",
            areaCity: cp.company.areaCity || "Manchester",
            services: ["Local SEO, AEO & GEO"],
            monthlyRetainer: cp.monthlyRetainer,
            setupFee: 500,
            status: (cp.status as "ONBOARDING" | "SPRINT_60_DAY" | "TOP_3_ACHIEVED" | "UPSELL_READY") || "ONBOARDING",
            dayCount: Math.max(
              1,
              Math.ceil((Date.now() - cp.startDate.getTime()) / 86_400_000)
            ),
            targetDays: 60,
            aiReceptionistActive: cp.aiReceptionistActive,
            tasks: cp.tasks.map((t) => ({
              id: t.id,
              title: t.title,
              completed: t.completed,
            })),
          }))
        : INITIAL_CLIENTS;

    return NextResponse.json({ services, leads, clients, persisted: true });
  } catch {
    return NextResponse.json({
      services: DEFAULT_SERVICES,
      leads: INITIAL_LEADS,
      clients: INITIAL_CLIENTS,
      persisted: false,
    });
  }
}
