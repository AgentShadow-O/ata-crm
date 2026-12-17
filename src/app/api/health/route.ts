import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { activeSheetFilter, loadActiveSheetId } from "@/lib/settings-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const base = { ok: true, service: "ATA Consulting CRM", timestamp: new Date().toISOString() };
  if (!req.nextUrl.searchParams.get("deep")) return NextResponse.json(base);

  // Deep check for the Settings page: can we reach the database, and has each migration been run?
  const sb = db;
  const activeSheet = await loadActiveSheetId();
  const count = async (table: string) => {
    try {
      // A real select (not a HEAD request): HEAD failures come back without an error body,
      // which made a missing table look like an empty one.
      let q = sb().from(table).select("*", { count: "exact" });
      // The sheet's "list" tab is a city index the app hides everywhere, so it isn't a lead.
      if (table === "Company") {
        q = q.not("sheetTabName", "ilike", "list");
        // Only count the leads that are shown in the app (the sheet in use).
        if (activeSheet) q = q.or(activeSheetFilter(activeSheet));
      }
      const { count: n, error, status } = await q.limit(1);
      return error || status >= 400 ? null : (n ?? 0);
    } catch {
      return null;
    }
  };
  const [leads, clients, calls, settingsTable, routinesTable] = await Promise.all([
    count("Company"),
    count("ClientProfile"),
    count("Activity"),
    count("Setting"),
    count("WorkTemplate"),
  ]);
  return NextResponse.json({
    ...base,
    database: leads !== null,
    counts: { leads, clients, calls },
    migrations: { core: leads !== null, settings: settingsTable !== null, routines: routinesTable !== null },
  });
}
