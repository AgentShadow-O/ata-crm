import { NextRequest, NextResponse } from "next/server";
import {
  extractSpreadsheetId,
  getStoredGoogleTokens,
  listSpreadsheetTabs,
} from "@/lib/google";

export async function POST(req: NextRequest) {
  try {
    const tokens = await getStoredGoogleTokens();
    if (!tokens?.access_token) {
      return NextResponse.json(
        { error: "Not connected to Google. Connect in Settings first." },
        { status: 401 }
      );
    }

    const { sheetUrlOrId } = (await req.json()) as { sheetUrlOrId?: string };
    if (!sheetUrlOrId) {
      return NextResponse.json(
        { error: "Provide a Google Sheet URL or ID" },
        { status: 400 }
      );
    }

    const spreadsheetId = extractSpreadsheetId(sheetUrlOrId);
    const tabs = await listSpreadsheetTabs(tokens, spreadsheetId);
    return NextResponse.json({ spreadsheetId, tabs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list tabs" },
      { status: 500 }
    );
  }
}
