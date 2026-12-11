import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { LeadRecord } from "@/lib/demo-data";

export async function POST(req: NextRequest) {
  try {
    const { leads, spreadsheetId } = (await req.json()) as {
      leads: LeadRecord[];
      spreadsheetId?: string;
    };
    if (!Array.isArray(leads)) {
      return NextResponse.json({ error: "leads array required" }, { status: 400 });
    }

    for (const lead of leads.slice(0, 150)) {
      const existing = await prisma.company.findFirst({
        where: {
          name: lead.companyName,
          sheetTabName: lead.sheetTab,
        },
      });

      if (existing) {
        await prisma.company.update({
          where: { id: existing.id },
          data: {
            areaCity: lead.areaCity,
            website: lead.website || undefined,
            competitorName: lead.competitorName || undefined,
            keyword: lead.keyword || undefined,
            sheetSourceId: spreadsheetId || undefined,
            sheetRowNumber: lead.sheetRow,
          },
        });
      } else {
        await prisma.company.create({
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
        });
      }
    }

    return NextResponse.json({ ok: true, count: leads.length });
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
