import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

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
    const svc = await prisma.service.create({
      data: {
        name: name.trim(),
        slug,
        description: description?.trim() || "Custom ATA Consulting service.",
        defaultBillingType: "MONTHLY",
        isActive: true,
        onboardingSteps: ["Kickoff call booked", "Access collected", "Live"],
      },
    });
    return NextResponse.json({ service: svc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Service creation failed" },
      { status: 500 }
    );
  }
}
