import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "ATA Consulting CRM",
    timestamp: new Date().toISOString(),
  });
}
