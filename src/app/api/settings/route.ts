import { NextRequest, NextResponse } from "next/server";
import { check, db } from "@/lib/supabase";
import { sanitizeSettings } from "@/lib/settings";
import { loadSettings } from "@/lib/settings-server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ settings: await loadSettings() });
}

export async function PUT(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const patch = sanitizeSettings(body);
    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "No valid settings in the request." }, { status: 400 });
    }
    const { error } = await db()
      .from("Setting")
      .upsert(
        Object.entries(patch).map(([key, value]) => ({ key, value })),
        { onConflict: "key" }
      );
    if (error) {
      const missing = /Setting|schema cache|relation/i.test(error.message);
      return NextResponse.json(
        {
          error: missing
            ? "Settings can't be saved yet: run supabase/migrations/20261216000000_settings_and_routines.sql in the Supabase SQL Editor."
            : error.message,
        },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true, settings: await loadSettings() });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not save settings" }, { status: 500 });
  }
}
