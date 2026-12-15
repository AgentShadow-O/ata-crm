import { NextRequest, NextResponse } from "next/server";
import { db, must } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  try {
    const { name, description } = (await req.json()) as {
      name: string;
      description?: string;
    };
    if (!name?.trim()) {
      return NextResponse.json({ error: "name required" }, { status: 400 });
    }
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const svc = must(
      await db()
        .from("Service")
        .insert({
          name: name.trim(),
          slug,
          description: description?.trim() || "Custom ATA Consulting service.",
          defaultBillingType: "MONTHLY",
          isActive: true,
          onboardingSteps: ["Kickoff call booked", "Access collected", "Live"],
        })
        .select()
        .single()
    );
    return NextResponse.json({ service: svc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Service creation failed" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const b = (await req.json()) as {
      id?: string;
      name?: string;
      description?: string;
      isActive?: boolean;
      defaultBillingType?: string;
      onboardingSteps?: string[];
    };
    if (!b.id) return NextResponse.json({ error: "id required" }, { status: 400 });
    const patch: Record<string, unknown> = {};
    if (b.name !== undefined) {
      if (!b.name.trim()) return NextResponse.json({ error: "name can't be empty" }, { status: 400 });
      patch.name = b.name.trim();
    }
    if (b.description !== undefined) patch.description = b.description.trim() || null;
    if (typeof b.isActive === "boolean") patch.isActive = b.isActive;
    if (b.defaultBillingType !== undefined) {
      if (!["MONTHLY", "ONE_TIME", "HYBRID"].includes(b.defaultBillingType)) {
        return NextResponse.json({ error: "Unknown billing type" }, { status: 400 });
      }
      patch.defaultBillingType = b.defaultBillingType;
    }
    if (b.onboardingSteps !== undefined) {
      patch.onboardingSteps = b.onboardingSteps.map((x) => String(x).trim()).filter(Boolean).slice(0, 30);
    }
    if (Object.keys(patch).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    const svc = must(await db().from("Service").update(patch).eq("id", b.id).select().single());
    return NextResponse.json({ service: svc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Service update failed" },
      { status: 500 }
    );
  }
}
