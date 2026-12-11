import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { LeadRecord } from "@/lib/demo-data";

export async function POST(req: NextRequest) {
  try {
    const { leads, spreadsheetId } = (await req.json()) as {
      leads: LeadRecord[];
      spreadsheetId?: string;
    };
    if (!Array.isArray(leads) || leads.length === 0) {
      return NextResponse.json({ error: "leads array required" }, { status: 400 });
    }

    const slice = leads.slice(0, 150);
    const tabName = slice[0]?.sheetTab || "Manchester";

    // Single query to find already-saved companies in this tab
    const existingCompanies = await prisma.company.findMany({
      where: { sheetTabName: tabName },
      select: { id: true, name: true },
    });
    const existingByName = new Map(
      existingCompanies.map((c) => [c.name.toLowerCase(), c.id])
    );

    const toCreate = slice.filter(
      (l) => !existingByName.has(l.companyName.toLowerCase())
    );

    // Process new companies in parallel batches of 15 (fast, <1s on Vercel)
    const BATCH = 15;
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

    const deal = await prisma.deal.findFirst({ where: { companyId } });
    if (deal) {
      await prisma.deal.update({
        where: { id: deal.id },
        data: {
          ...(stage ? { stage } : {}),
          ...(servicePitch ? { title: servicePitch } : {}),
          ...(typeof customMrr === "number" ? { customMrr } : {}),
        },
      });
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

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update lead failed" },
      { status: 500 }
    );
  }
}
