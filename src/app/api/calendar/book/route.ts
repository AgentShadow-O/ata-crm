import { NextRequest, NextResponse } from "next/server";
import { createGoogleCalendarEvent, getStoredGoogleTokens } from "@/lib/google";
import { check, db } from "@/lib/supabase";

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
      companyId?: string;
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

    // Link the meeting to the lead. The Google event already exists, so a
    // failure here must not report the booking as failed.
    if (body.companyId && event.id) {
      try {
        check(
          await db().from("CalendarEvent").insert({
            companyId: body.companyId,
            googleEventId: event.id,
            title: event.title,
            startAt: new Date(event.startAt).toISOString(),
            endAt: new Date(event.endAt).toISOString(),
            meetLink: event.meetLink || null,
          })
        );
      } catch {
        // Lead not saved yet, or database unreachable.
      }
    }

    return NextResponse.json({ event });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Calendar booking failed" },
      { status: 500 }
    );
  }
}
