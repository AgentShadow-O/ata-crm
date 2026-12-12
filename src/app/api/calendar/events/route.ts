import { NextRequest, NextResponse } from "next/server";
import {
  deleteGoogleCalendarEvent,
  getStoredGoogleTokens,
  listGoogleCalendarEvents,
} from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const tokens = await getStoredGoogleTokens();
    if (!tokens?.access_token) {
      return NextResponse.json({ connected: false, events: [] });
    }

    const timeMin = req.nextUrl.searchParams.get("timeMin") ?? undefined;
    const timeMax = req.nextUrl.searchParams.get("timeMax") ?? undefined;

    const events = await listGoogleCalendarEvents(tokens, { timeMin, timeMax });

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

export async function DELETE(req: NextRequest) {
  try {
    const tokens = await getStoredGoogleTokens();
    if (!tokens?.access_token) {
      return NextResponse.json(
        { error: "Connect Google Account in Settings to manage calendar events." },
        { status: 401 }
      );
    }

    const eventId = req.nextUrl.searchParams.get("eventId");
    if (!eventId) {
      return NextResponse.json(
        { error: "eventId query parameter is required" },
        { status: 400 }
      );
    }

    await deleteGoogleCalendarEvent(tokens, eventId);
    return NextResponse.json({ deleted: true, eventId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Calendar delete failed" },
      { status: 500 }
    );
  }
}
