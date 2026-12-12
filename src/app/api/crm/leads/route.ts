import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { LeadRecord } from "@/lib/demo-data";

export const maxDuration = 60;

const MAX_LEADS = 1000;

export async function POST(req: NextRequest) {
  try {
    const { leads, spreadsheetId } = (await req.json()) as {
      leads: LeadRecord[];
      spreadsheetId?: string;
    };
    if (!Array.isArray(leads) || leads.length === 0) {
      return NextResponse.json({ error: "leads array required" }, { status: 400 });
    }

    const slice = leads.slice(0, MAX_LEADS);
    const tabName = slice[0]?.sheetTab || "Manchester";

    // Single query to find already-saved companies in this tab
    const existingCompanies = await prisma.company.findMany({
      where: { sheetTabName: tabName },
      select: { id: true, name: true },
    });
    const existingByName = new Map(
      existingCompanies.map((c) => [c.name.toLowerCase(), c.id])
    );

    // Skip companies already saved AND duplicate names inside this batch.
    const seen = new Set<string>();
    const toCreate = slice.filter((l) => {
      const key = l.companyName.toLowerCase();
      if (existingByName.has(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // Keep sheet row numbers current for companies we already have.
    const moved = slice.filter((l) => existingByName.has(l.companyName.toLowerCase()));
    for (let i = 0; i < moved.length; i += 25) {
      await Promise.all(
        moved.slice(i, i + 25).map((l) =>
          prisma.company.update({
            where: { id: existingByName.get(l.companyName.toLowerCase())! },
            data: { sheetRowNumber: l.sheetRow },
          })
        )
      );
    }

    // Create new companies in parallel batches.
    const BATCH = 25;
    for (let i = 0; i < toCreate.length; i += BATCH) {
      await Promise.all(
        toCreate.slice(i, i + BATCH).map((lead) =>
          prisma.company.create({
            data: {
              name: lead.companyName,
              areaCity: lead.areaCity,
              website: lead.website || undefined,
              competitorName: lead.competitorName || undefined,
              keyword: lead.keyword || undefined,
              sheetSourceId: spreadsheetId || undefined,
              sheetTabName: lead.sheetTab,
              sheetRowNumber: lead.sheetRow,
              contacts: {
                create: {
                  fullName: lead.ownerName || "Owner / Director",
                  phone: lead.phone,
                  phoneType: lead.phoneType,
                },
              },
              deals: {
                create: {
                  title: lead.servicePitch || "Local SEO, AEO & GEO",
                  stage: lead.stage || "SHEET_LEAD",
                  customMrr: lead.customMrr || 1200,
                  customSetupFee: lead.customSetupFee || 500,
                },
              },
            },
          })
        )
      );
    }

    return NextResponse.json({
      ok: true,
      created: toCreate.length,
      total: slice.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Save leads failed" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { companyId, stage, servicePitch, customMrr, note } =
      (await req.json()) as {
        companyId: string;
        stage?: string;
        servicePitch?: string;
        customMrr?: number;
        note?: string;
      };

    if (!companyId) {
      return NextResponse.json({ error: "companyId required" }, { status: 400 });
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true },
    });
    if (!company) {
      // Demo / not-yet-saved lead: nothing to persist.
      return NextResponse.json({ ok: true, persisted: false });
    }

    const deal = await prisma.deal.findFirst({ where: { companyId } });
    if (deal) {
      await prisma.deal.update({
        where: { id: deal.id },
        data: {
          ...(stage ? { stage } : {}),
          ...(servicePitch ? { title: servicePitch } : {}),
          ...(typeof customMrr === "number" && Number.isFinite(customMrr)
            ? { customMrr }
            : {}),
          ...(stage ? { closedAt: stage === "CLOSED_WON" || stage === "CLOSED_LOST" ? new Date() : null } : {}),
        },
      });
    }

    // Winning a deal turns the company into an onboarding client; moving it back removes onboarding.
    let syncedClient = null;
    if (stage && stage !== "CLOSED_WON") {
      await prisma.clientProfile.deleteMany({ where: { companyId } });
    } else if (stage === "CLOSED_WON") {
      const existing = await prisma.clientProfile.findUnique({
        where: { companyId },
        include: { company: { include: { contacts: true } }, tasks: true },
      });
      if (existing) {
        syncedClient = existing;
      } else {
        const mrr =
          typeof customMrr === "number" && Number.isFinite(customMrr)
            ? customMrr
            : (deal?.customMrr ?? 0);
        const service = await prisma.service.findFirst({
          where: { isActive: true },
          orderBy: { createdAt: "asc" },
        });
        const steps = service?.onboardingSteps?.length
          ? service.onboardingSteps
          : ["Kickoff call booked", "Access collected", "Live"];
        syncedClient = await prisma.clientProfile.create({
          data: {
            companyId,
            monthlyRetainer: mrr,
            status: "ONBOARDING",
            targetTop3Date: new Date(Date.now() + 60 * 86_400_000),
            tasks: {
              create: steps.map((title) => ({
                title,
                serviceName: service?.name,
              })),
            },
          },
          include: { company: { include: { contacts: true } }, tasks: true },
        });
      }
    }

    if (note) {
      await prisma.activity.create({
        data: {
          companyId,
          type: "COLD_CALL",
          notes: note,
        },
      });
    }

    return NextResponse.json({
      ok: true,
      client: syncedClient
        ? {
            id: syncedClient.id,
            companyName: syncedClient.company.name,
            ownerName: syncedClient.company.contacts[0]?.fullName || "Owner",
            areaCity: syncedClient.company.areaCity || "Manchester",
            services: ["Local SEO, AEO & GEO"],
            monthlyRetainer: syncedClient.monthlyRetainer,
            setupFee: 500,
            status: syncedClient.status,
            dayCount: Math.max(
              1,
              Math.ceil((Date.now() - syncedClient.startDate.getTime()) / 86_400_000)
            ),
            targetDays: 60,
            aiReceptionistActive: syncedClient.aiReceptionistActive,
            tasks: syncedClient.tasks.map((t) => ({
              id: t.id,
              title: t.title,
              completed: t.completed,
            })),
          }
        : null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update lead failed" },
      { status: 500 }
    );
  }
}
