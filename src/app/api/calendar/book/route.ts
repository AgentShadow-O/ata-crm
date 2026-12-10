import { NextRequest, NextResponse } from "next/server";
import { createGoogleCalendarEvent, getStoredGoogleTokens } from "@/lib/google";

export async function POST(req: NextRequest) {
  try {
    const tokens = await getStoredGoogleTokens();
    if (!tokens?.access_token) {
      return NextResponse.json(
        { error: "Connect Google Account in Settings to book on Google Calendar." },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      summary?: string;
      description?: string;
      startIso?: string;
      endIso?: string;
      attendeeEmail?: string;
    };

    if (!body.summary || !body.startIso || !body.endIso) {
      return NextResponse.json(
        { error: "summary, startIso, and endIso are required" },
        { status: 400 }
      );
    }

    const rawEvent = await createGoogleCalendarEvent(tokens, {
      summary: body.summary,
      description: body.description,
      startIso: body.startIso,
      endIso: body.endIso,
      attendeeEmail: body.attendeeEmail,
    });

    const event = {
      id: rawEvent.id ?? "",
      title: rawEvent.summary ?? body.summary,
      startAt: rawEvent.start?.dateTime ?? rawEvent.start?.date ?? body.startIso,
      endAt: rawEvent.end?.dateTime ?? rawEvent.end?.date ?? body.endIso,
      meetLink:
        rawEvent.hangoutLink ??
        rawEvent.conferenceData?.entryPoints?.find(
          (ep) => ep.entryPointType === "video"
        )?.uri ??
        "",
      description: rawEvent.description ?? body.description ?? "",
    };

    return NextResponse.json({ event });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Calendar booking failed" },
      { status: 500 }
    );
  }
}
