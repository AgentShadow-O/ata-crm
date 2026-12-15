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
