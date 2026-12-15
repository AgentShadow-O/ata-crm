import { NextRequest, NextResponse } from "next/server";
import { check, db } from "@/lib/supabase";

const STATUSES = ["ONBOARDING", "SPRINT_60_DAY", "TOP_3_ACHIEVED", "UPSELL_READY", "ACTIVE"];

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      clientId?: string;
      aiReceptionistActive?: boolean;
      status?: string;
    };
    if (!body.clientId) {
      return NextResponse.json({ error: "clientId required" }, { status: 400 });
    }
    const patch: Record<string, unknown> = {};
    if (typeof body.aiReceptionistActive === "boolean") patch.aiReceptionistActive = body.aiReceptionistActive;
    if (body.status !== undefined) {
      if (!STATUSES.includes(body.status)) {
        return NextResponse.json({ error: "Unknown client status" }, { status: 400 });
      }
      patch.status = body.status;
    }
    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }
    check(await db().from("ClientProfile").update(patch).eq("id", body.clientId));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Client update failed" },
      { status: 500 }
    );
  }
}
