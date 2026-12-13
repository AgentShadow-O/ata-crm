import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { LeadRecord } from "@/lib/demo-data";
import { CALL_OUTCOMES, CallOutcome, endsFollowUp, stageForOutcome } from "@/lib/leads";

export const maxDuration = 60;

const MAX_LEADS = 1000;

const STAGES: LeadRecord["stage"][] = [
  "SHEET_LEAD",
  "ATTEMPTING",
  "CONNECTED",
  "CALL_BOOKED",
  "PROPOSAL",
  "CLOSED_WON",
  "CLOSED_LOST",
];

export async function POST(req: NextRequest) {
  try {
    const { leads, spreadsheetId } = (await req.json()) as {
      leads: LeadRecord[];
      spreadsheetId?: string;
    };
    if (!Array.isArray(leads) || leads.length === 0) {
      return NextResponse.json({ error: "leads array required" }, { status: 400 });
    }

    const slice = leads.filter((l) => l.sheetTab?.trim().toLowerCase() !== "list").slice(0, MAX_LEADS);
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
    const body = (await req.json()) as {
      companyId: string;
      stage?: LeadRecord["stage"];
      servicePitch?: string;
      customMrr?: number;
      note?: string;
      outcome?: CallOutcome;
      nextActionAt?: string | null;
    };
    const { companyId, servicePitch, customMrr, note, outcome, nextActionAt } = body;

    if (!companyId) {
      return NextResponse.json({ error: "companyId required" }, { status: 400 });
    }
    if (body.stage && !STAGES.includes(body.stage)) {
      return NextResponse.json({ error: "Unknown stage" }, { status: 400 });
    }
    if (outcome && !CALL_OUTCOMES.some((o) => o.value === outcome)) {
      return NextResponse.json({ error: "Unknown call outcome" }, { status: 400 });
    }
    if (nextActionAt && Number.isNaN(Date.parse(nextActionAt))) {
      return NextResponse.json({ error: "nextActionAt must be an ISO date or null" }, { status: 400 });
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
    // A call outcome must never pull a won client back and drop their onboarding.
    if (outcome && deal?.stage === "CLOSED_WON") {
      return NextResponse.json(
        { error: "This lead is already a client, so a call outcome can't change its stage." },
        { status: 409 }
      );
    }

    const stage = outcome ? stageForOutcome(outcome) : body.stage;
    const stageChanged = Boolean(stage && deal && stage !== deal.stage);

    // undefined = leave the date alone.
    let nextActionDate: Date | null | undefined;
    if (outcome) {
      nextActionDate = endsFollowUp(stage!)
        ? null
        : new Date(nextActionAt ?? Date.now() + 86_400_000);
    } else if (nextActionAt !== undefined) {
      nextActionDate = nextActionAt === null ? null : new Date(nextActionAt);
    } else if (stageChanged && endsFollowUp(stage!)) {
      nextActionDate = null;
    }

    const writes: Prisma.PrismaPromise<unknown>[] = [];

    if (deal) {
      const data: Prisma.DealUpdateInput = {
        ...(stageChanged
          ? {
              stage,
              closedAt: stage === "CLOSED_WON" || stage === "CLOSED_LOST" ? new Date() : null,
            }
          : {}),
        ...(servicePitch ? { title: servicePitch } : {}),
        ...(typeof customMrr === "number" && Number.isFinite(customMrr) ? { customMrr } : {}),
        ...(nextActionDate !== undefined ? { nextActionDate } : {}),
      };
      if (Object.keys(data).length) {
        writes.push(prisma.deal.update({ where: { id: deal.id }, data }));
      }
    }

    // MRR is summed from client retainers, so a new price has to reach them too.
    if (typeof customMrr === "number" && Number.isFinite(customMrr)) {
      writes.push(prisma.clientProfile.updateMany({ where: { companyId }, data: { monthlyRetainer: customMrr } }));
    }

    // Moving a deal away from won removes onboarding.
    if (stageChanged && stage !== "CLOSED_WON") {
      writes.push(prisma.clientProfile.deleteMany({ where: { companyId } }));
    }

    const type = outcome ? "COLD_CALL" : stageChanged ? "STAGE_CHANGE" : note ? "NOTE" : null;
    if (type) {
      writes.push(
        prisma.activity.create({
          data: { companyId, type, outcome: outcome ?? null, notes: note || null },
        })
      );
    }

    await prisma.$transaction(writes);

    // Winning a deal turns the company into an onboarding client.
    let syncedClient = null;
    if (stage === "CLOSED_WON") {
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

    return NextResponse.json({
      ok: true,
      client: syncedClient
        ? {
            id: syncedClient.id,
            companyName: syncedClient.company.name,
            ownerName: syncedClient.company.contacts[0]?.fullName || "Owner",
            areaCity: syncedClient.company.areaCity || "",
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
