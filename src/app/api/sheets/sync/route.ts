import { NextRequest, NextResponse } from "next/server";
import {
  classifyUkOrUsPhone,
  extractSpreadsheetId,
  getStoredGoogleTokens,
  readGoogleSheetTab,
  updateGoogleSheetCallOutcome,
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

    const body = (await req.json()) as {
      sheetUrlOrId?: string;
      tabName?: string;
    };

    if (!body.sheetUrlOrId || !body.tabName) {
      return NextResponse.json(
        { error: "sheetUrlOrId and tabName are required" },
        { status: 400 }
      );
    }

    const spreadsheetId = extractSpreadsheetId(body.sheetUrlOrId);
    const rows = await readGoogleSheetTab(
      tokens,
      spreadsheetId,
      `${body.tabName}!A1:AC250`
    );

    if (rows.length <= 2) {
      return NextResponse.json({ spreadsheetId, imported: 0, leads: [] });
    }

    const leads = rows
      .slice(2)
      .map((row, idx) => {
        const companyName = (row[0] ?? "").trim();
        if (!companyName) return null;
        const phoneRaw = row[4] ?? "";
        const classified = classifyUkOrUsPhone(phoneRaw);
        const abStatus = (row[27] ?? "").toLowerCase();
        const statusLabel = abStatus.includes("book")
          ? "booked"
          : abStatus.includes("call")
            ? "callback"
            : abStatus.includes("onboard")
              ? "onboarding"
              : abStatus.includes("top")
                ? "top 3 hit"
                : "sheet lead";

        return {
          id: `sheet-${body.tabName}-${idx + 3}`,
          companyName,
          ownerName: row[9] || "Owner / Director",
          areaCity: row[12] || body.tabName,
          phone: classified.normalized || phoneRaw || "Not listed",
          phoneType: classified.phoneType,
          website: row[5] ?? "",
          competitorName: row[14] ?? "",
          keyword: row[21] ?? "",
          talkingPoints: row[16] ?? "",
          servicePitch: "Local SEO, AEO & GEO",
          customMrr: 1200,
          customSetupFee: 500,
          stage: "SHEET_LEAD",
          statusLabel,
          nextCallDate: row[28] || "Today",
          sheetTab: body.tabName,
          sheetRow: idx + 3,
        };
      })
      .filter(Boolean);

    return NextResponse.json({
      spreadsheetId,
      imported: leads.length,
      leads,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sheet sync failed" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const tokens = await getStoredGoogleTokens();
    if (!tokens?.access_token) {
      return NextResponse.json(
        { error: "Not connected to Google" },
        { status: 401 }
      );
    }

    const { sheetUrlOrId, tabName, rowNumber, outcome, callDate } =
      (await req.json()) as {
        sheetUrlOrId: string;
        tabName: string;
        rowNumber: number;
        outcome: string;
        callDate: string;
      };

    const spreadsheetId = extractSpreadsheetId(sheetUrlOrId);
    await updateGoogleSheetCallOutcome(
      tokens,
      spreadsheetId,
      tabName,
      rowNumber,
      outcome,
      callDate
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Write-back failed" },
      { status: 500 }
    );
  }
}
