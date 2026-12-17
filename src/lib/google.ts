import { google } from "googleapis";
import { cookies } from "next/headers";
import { check, db } from "@/lib/supabase";
import { colLetter, detectLayout } from "@/lib/sheetLayout";

export const GOOGLE_COOKIE_NAME = "ata_google_tokens";

export interface StoredGoogleTokens {
  access_token: string;
  refresh_token?: string;
  expiry_date?: number;
  email?: string;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
}

export function getGoogleOAuthClient(origin?: string) {
  const rawBase =
    origin ??
    process.env.NEXTAUTH_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000");
  const baseUrl = rawBase.replace(/\/+$/, "");
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${baseUrl}/api/auth/callback/google`
  );
}

export async function getValidGoogleAuth(tokens: StoredGoogleTokens) {
  const auth = getGoogleOAuthClient();
  auth.setCredentials(tokens);
  if (
    tokens.refresh_token &&
    tokens.expiry_date &&
    tokens.expiry_date <= Date.now() + 60_000
  ) {
    const { credentials } = await auth.refreshAccessToken();
    const merged = { ...tokens, ...credentials };
    auth.setCredentials(merged);
    if (tokens.email && merged.access_token) {
      try {
        check(
          await db()
            .from("GoogleAccount")
            .update({
              accessToken: merged.access_token,
              expiresAt: merged.expiry_date ? Math.floor(merged.expiry_date / 1000) : null,
            })
            .eq("email", tokens.email)
        );
      } catch {
        // DB optional; the refresh still works for this request
      }
    }
  }
  return auth;
}

export function getGoogleAuthUrl(origin?: string): string {
  const client = getGoogleOAuthClient(origin);
  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [
      "https://www.googleapis.com/auth/spreadsheets",
      "https://www.googleapis.com/auth/calendar",
      "https://www.googleapis.com/auth/userinfo.email",
    ],
  });
}

export async function getStoredGoogleTokens(): Promise<StoredGoogleTokens | null> {
  const store = await cookies();
  const raw = store.get(GOOGLE_COOKIE_NAME)?.value;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as StoredGoogleTokens;
      if (parsed?.access_token) {
        const stale =
          parsed.expiry_date && parsed.expiry_date <= Date.now() + 60_000;
        if (stale && parsed.email) {
          try {
            const { data: fresh } = await db()
              .from("GoogleAccount")
              .select("*")
              .eq("email", parsed.email)
              .maybeSingle();
            const freshExpiry = fresh?.expiresAt ? fresh.expiresAt * 1000 : 0;
            if (fresh?.accessToken && freshExpiry > (parsed.expiry_date ?? 0)) {
              return {
                access_token: fresh.accessToken,
                refresh_token: fresh.refreshToken ?? parsed.refresh_token,
                expiry_date: freshExpiry,
                email: fresh.email,
              };
            }
          } catch {
            // fall through to cookie copy
          }
        }
        return parsed;
      }
    } catch {
      // Fall through to DB lookup
    }
  }

  try {
    const { data: dbAccount } = await db()
      .from("GoogleAccount")
      .select("*")
      .order("updatedAt", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (dbAccount?.accessToken) {
      return {
        access_token: dbAccount.accessToken,
        refresh_token: dbAccount.refreshToken ?? undefined,
        expiry_date: dbAccount.expiresAt ? dbAccount.expiresAt * 1000 : undefined,
        email: dbAccount.email,
      };
    }
  } catch {
    // DB optional in offline/demo mode
  }

  return null;
}

export function quoteSheetName(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

export function extractSpreadsheetId(input: string): string {
  const match = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  return input.trim();
}

export function classifyUkOrUsPhone(raw?: string | null): {
  normalized: string;
  phoneType: "MOBILE_WHATSAPP" | "LANDLINE" | "FREEPHONE" | "UNKNOWN";
} {
  if (!raw) return { normalized: "", phoneType: "UNKNOWN" };
  const cleaned = raw.replace(/[^\d+]/g, "");
  if (!cleaned) return { normalized: "", phoneType: "UNKNOWN" };

  if (/^(\+447|447|07)\d{9}$/.test(cleaned)) {
    const normalized = cleaned.startsWith("07")
      ? `+44${cleaned.slice(1)}`
      : cleaned.startsWith("44")
        ? `+${cleaned}`
        : cleaned;
    return { normalized, phoneType: "MOBILE_WHATSAPP" };
  }

  if (/^(\+44800|0800|\+44808|0808)/.test(cleaned)) {
    return { normalized: cleaned, phoneType: "FREEPHONE" };
  }

  if (/^(\+44[123]|0[123])/.test(cleaned)) {
    return { normalized: cleaned, phoneType: "LANDLINE" };
  }

  return { normalized: cleaned, phoneType: "UNKNOWN" };
}

export async function listSpreadsheetTabs(
  tokens: StoredGoogleTokens,
  spreadsheetId: string
): Promise<{ title: string; sheetId: number }[]> {
  const auth = await getValidGoogleAuth(tokens);
  const sheets = google.sheets({ version: "v4", auth });
  const res = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(sheetId,title)",
  });
  return (res.data.sheets ?? []).map((s) => ({
    title: s.properties?.title ?? "Sheet1",
    sheetId: s.properties?.sheetId ?? 0,
  }));
}

export async function readGoogleSheetTab(
  tokens: StoredGoogleTokens,
  spreadsheetId: string,
  range: string
) {
  const auth = await getValidGoogleAuth(tokens);
  const sheets = google.sheets({ version: "v4", auth });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range,
  });
  return res.data.values ?? [];
}

export async function updateGoogleSheetCallOutcome(
  tokens: StoredGoogleTokens,
  spreadsheetId: string,
  tabName: string,
  rowNumber: number,
  outcome: string,
  callDate: string
) {
  const auth = await getValidGoogleAuth(tokens);
  const sheets = google.sheets({ version: "v4", auth });
  const tab = quoteSheetName(tabName);

  // Find the tab's Status / Call date columns from its header row.
  const head = (
    await sheets.spreadsheets.values.get({ spreadsheetId, range: `${tab}!A1:AC3` })
  ).data.values as string[][] | undefined;
  const layout = detectLayout(head ?? []);
  if (!layout) {
    throw new Error(`"${tabName}" has no header row with a Name and a Phone column, so the sheet was not updated.`);
  }
  if (rowNumber <= layout.headerRow) {
    throw new Error(`Row ${rowNumber} is a header row, so the sheet was not updated.`);
  }

  let { status, callDate: dateCol } = layout.cols;
  let nextFree = layout.width;
  const data: { range: string; values: string[][] }[] = [];
  // A tab without these columns gets them added after its last column.
  if (status < 0) {
    status = nextFree++;
    data.push({ range: `${tab}!${colLetter(status)}${layout.headerRow}`, values: [["Call status"]] });
  }
  if (dateCol < 0) {
    dateCol = nextFree++;
    data.push({ range: `${tab}!${colLetter(dateCol)}${layout.headerRow}`, values: [["Call date"]] });
  }
  data.push(
    { range: `${tab}!${colLetter(status)}${rowNumber}`, values: [[outcome]] },
    { range: `${tab}!${colLetter(dateCol)}${rowNumber}`, values: [[callDate]] }
  );

  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: { valueInputOption: "USER_ENTERED", data },
  });
}

export interface CalendarEventItem {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  meetLink: string;
  description: string;
  htmlLink: string;
}

export async function listGoogleCalendarEvents(
  tokens: StoredGoogleTokens,
  options?: { timeMin?: string; timeMax?: string }
): Promise<CalendarEventItem[]> {
  const auth = await getValidGoogleAuth(tokens);
  const calendar = google.calendar({ version: "v3", auth });
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const defaultMax = new Date(now.getTime() + 45 * 24 * 60 * 60 * 1000);

  const res = await calendar.events.list({
    calendarId: "primary",
    timeMin: options?.timeMin ?? startOfMonth.toISOString(),
    timeMax: options?.timeMax ?? defaultMax.toISOString(),
    maxResults: 250,
    singleEvents: true,
    orderBy: "startTime",
  });

  return (res.data.items ?? []).map((ev) => ({
    id: ev.id ?? "",
    title: ev.summary ?? "Untitled Call",
    startAt: ev.start?.dateTime ?? ev.start?.date ?? "",
    endAt: ev.end?.dateTime ?? ev.end?.date ?? "",
    meetLink:
      ev.hangoutLink ??
      ev.conferenceData?.entryPoints?.find((ep) => ep.entryPointType === "video")
        ?.uri ??
      "",
    description: ev.description ?? "",
    htmlLink: ev.htmlLink ?? "",
  }));
}

export async function createGoogleCalendarEvent(
  tokens: StoredGoogleTokens,
  params: {
    summary: string;
    description?: string;
    startIso: string;
    endIso: string;
    attendeeEmail?: string;
  }
) {
  const auth = await getValidGoogleAuth(tokens);
  const calendar = google.calendar({ version: "v3", auth });
  const res = await calendar.events.insert({
    calendarId: "primary",
    conferenceDataVersion: 1,
    // Without this Google adds the guest but never emails the invite.
    sendUpdates: params.attendeeEmail ? "all" : "none",
    requestBody: {
      summary: params.summary,
      description: params.description,
      start: { dateTime: params.startIso },
      end: { dateTime: params.endIso },
      attendees: params.attendeeEmail
        ? [{ email: params.attendeeEmail }]
        : undefined,
      conferenceData: {
        createRequest: {
          requestId: `ata-${Date.now()}`,
          conferenceSolutionKey: { type: "hangoutsMeet" },
        },
      },
    },
  });
  return res.data;
}

export async function deleteGoogleCalendarEvent(
  tokens: StoredGoogleTokens,
  eventId: string
): Promise<void> {
  const auth = await getValidGoogleAuth(tokens);
  const calendar = google.calendar({ version: "v3", auth });
  await calendar.events.delete({
    calendarId: "primary",
    eventId,
    // Guests were invited by email, so they need the cancellation too.
    sendUpdates: "all",
  });
}
