import { NextRequest, NextResponse } from "next/server";
import {
  extractSpreadsheetId,
  getStoredGoogleTokens,
  listSpreadsheetTabs,
} from "@/lib/google";

async function scrapeTabsFromHtmlView(
  spreadsheetId: string
): Promise<{ title: string; sheetId: number }[]> {
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/htmlview`;
  let html = "";
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return [];
    html = await res.text();
  } catch {
    return [];
  }

  // Google Sheets htmlview embeds items.push({name: "...", pageUrl: "...", gid: "..."})
  const tabs: { title: string; sheetId: number }[] = [];
  const seen = new Set<string>();
  const regex = /items\.push\(\{name:\s*"([^"]+)",\s*pageUrl:\s*"[^"]*",\s*gid:\s*"(\d+)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const title = match[1].replace(/\\u0026/g, "&").replace(/\\"/g, '"');
    const sheetId = Number(match[2]);
    if (!seen.has(title)) {
      seen.add(title);
      tabs.push({ title, sheetId });
    }
  }
  return tabs;
}

export async function POST(req: NextRequest) {
  try {
    const { sheetUrlOrId } = (await req.json()) as { sheetUrlOrId?: string };
    if (!sheetUrlOrId) {
      return NextResponse.json(
        { error: "Provide a Google Sheet URL or ID" },
        { status: 400 }
      );
    }

    const spreadsheetId = extractSpreadsheetId(sheetUrlOrId);
    const tokens = await getStoredGoogleTokens();

    if (tokens?.access_token) {
      try {
        const tabs = await listSpreadsheetTabs(tokens, spreadsheetId);
        return NextResponse.json({ spreadsheetId, mode: "oauth", tabs });
      } catch {
        // Expired/revoked token or no access: fall back to the public view.
      }
    }

    const htmlTabs = await scrapeTabsFromHtmlView(spreadsheetId);
    if (htmlTabs.length > 0) {
      return NextResponse.json({
        spreadsheetId,
        mode: "public_html",
        tabs: htmlTabs,
      });
    }

    return NextResponse.json(
      { error: "Not connected to Google. Connect in Settings or share sheet with link." },
      { status: 401 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list tabs" },
      { status: 500 }
    );
  }
}
