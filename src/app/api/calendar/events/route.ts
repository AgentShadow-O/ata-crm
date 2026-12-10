import { NextResponse } from "next/server";
import { getStoredGoogleTokens, listGoogleCalendarEvents } from "@/lib/google";

export async function GET() {
  try {
    const tokens = await getStoredGoogleTokens();
    if (!tokens?.access_token) {
      return NextResponse.json({ connected: false, events: [] });
    }

    const items = await listGoogleCalendarEvents(tokens);
    const events = items.map((ev) => ({
      id: ev.id ?? String(Math.random()),
      title: ev.summary ?? "Untitled Call",
      startAt: ev.start?.dateTime ?? ev.start?.date ?? "",
      meetLink: ev.hangoutLink ?? ev.htmlLink ?? "",
      description: ev.description ?? "",
    }));

    return NextResponse.json({ connected: true, events });
  } catch (err) {
    return NextResponse.json(
      {
        connected: false,
        events: [],
        error: err instanceof Error ? err.message : "Calendar fetch failed",
      },
      { status: 500 }
    );
  }
}
