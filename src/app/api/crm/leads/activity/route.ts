import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const companyId = req.nextUrl.searchParams.get("companyId");
  if (!companyId) {
    return NextResponse.json({ error: "companyId required" }, { status: 400 });
  }
  try {
    const activities = await prisma.activity.findMany({
      where: { companyId },
      orderBy: { occurredAt: "desc" },
      take: 50,
      select: { id: true, type: true, outcome: true, notes: true, occurredAt: true },
    });
    return NextResponse.json({ activities });
  } catch {
    return NextResponse.json({ error: "Could not load activity" }, { status: 500 });
  }
}
