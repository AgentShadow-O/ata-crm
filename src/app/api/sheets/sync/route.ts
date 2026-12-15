import { NextRequest, NextResponse } from "next/server";
import { loadSettings } from "@/lib/settings-server";
import {
  classifyUkOrUsPhone,
  extractSpreadsheetId,
  getStoredGoogleTokens,
  quoteSheetName,
  readGoogleSheetTab,
  updateGoogleSheetCallOutcome,
} from "@/lib/google";

function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    const next = csv[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      sheetUrlOrId?: string;
      tabName?: string;
    };

    const settings = await loadSettings();
    if (!body.sheetUrlOrId || !body.tabName) {
      return NextResponse.json(
        { error: "sheetUrlOrId and tabName are required" },
        { status: 400 }
      );
    }

    if (body.tabName.trim().toLowerCase() === "list") {
      return NextResponse.json({ error: "The list tab is an index of cities, not leads." }, { status: 400 });
    }

    const spreadsheetId = extractSpreadsheetId(body.sheetUrlOrId);
    const tokens = await getStoredGoogleTokens();
    let rows: string[][] = [];
    let mode: "oauth" | "public_csv" = "oauth";

    if (tokens?.access_token) {
      rows = await readGoogleSheetTab(
        tokens,
        spreadsheetId,
        `${quoteSheetName(body.tabName)}!A1:AC1000`
      );
    } else {
      // Fallback: works immediately on link-shared sheets without OAuth
      mode = "public_csv";
      const csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
        body.tabName
      )}`;
      const csvRes = await fetch(csvUrl, {
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      if (!csvRes.ok) {
        return NextResponse.json(
          {
            error:
              "Sheet is private. Connect Google in Settings or set sheet access to 'Anyone with the link'.",
          },
          { status: 401 }
        );
      }
      const csvText = await csvRes.text();
      rows = parseCsvRows(csvText);
    }

    if (rows.length <= 2) {
      return NextResponse.json({ spreadsheetId, mode, imported: 0, leads: [] });
    }

    const leads = rows
      .slice(2)
      .map((row, idx) => {
        const companyName = (row[0] ?? "").trim();
        if (!companyName) return null;
        const phoneRaw = row[4] ?? "";
        const classified = classifyUkOrUsPhone(phoneRaw);
        const abStatus = (row[27] ?? "").toLowerCase();
        const lost = abStatus.includes("not interested");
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
          servicePitch: "Local SEO, AEO & GEO",
          customMrr: settings.defaultMrr,
          customSetupFee: settings.defaultSetupFee,
          stage: lost
            ? "CLOSED_LOST"
            : statusLabel === "booked"
              ? "CALL_BOOKED"
              : statusLabel === "callback"
                ? "ATTEMPTING"
                : statusLabel === "onboarding" || statusLabel === "top 3 hit"
                  ? "CLOSED_WON"
                  : "SHEET_LEAD",
          statusLabel,
          nextCallDate: row[28] || "Today",
          sheetTab: body.tabName,
          sheetRow: idx + 3,
        };
      })
      .filter(Boolean);

    return NextResponse.json({
      spreadsheetId,
      mode,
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
        { error: "Connect Google in Settings for live sheet write-back" },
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

    if (!sheetUrlOrId || !tabName || !Number.isInteger(rowNumber) || rowNumber < 1) {
      return NextResponse.json(
        { error: "sheetUrlOrId, tabName and a valid rowNumber are required" },
        { status: 400 }
      );
    }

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
