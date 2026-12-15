import { NextRequest, NextResponse } from "next/server";
import { db, must } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const companyId = req.nextUrl.searchParams.get("companyId");
  if (!companyId) {
    return NextResponse.json({ error: "companyId required" }, { status: 400 });
  }
  try {
    const activities = must(
      await db()
        .from("Activity")
        .select("id,type,outcome,notes,occurredAt")
        .eq("companyId", companyId)
        .order("occurredAt", { ascending: false })
        .limit(50)
    );
    return NextResponse.json({ activities });
  } catch {
    return NextResponse.json({ error: "Could not load activity" }, { status: 500 });
  }
}
