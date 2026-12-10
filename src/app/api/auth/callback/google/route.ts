import { NextRequest, NextResponse } from "next/server";
import { google } from "googleapis";
import {
  getGoogleOAuthClient,
  GOOGLE_COOKIE_NAME,
  StoredGoogleTokens,
} from "@/lib/google";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";

  if (!code) {
    return NextResponse.redirect(new URL("/settings?error=no_code", baseUrl));
  }

  try {
    const client = getGoogleOAuthClient();
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    const oauth2 = google.oauth2({ version: "v2", auth: client });
    const userInfo = await oauth2.userinfo.get();

    const payload: StoredGoogleTokens = {
      access_token: tokens.access_token ?? "",
      refresh_token: tokens.refresh_token ?? undefined,
      expiry_date: tokens.expiry_date ?? undefined,
      email: userInfo.data.email ?? undefined,
    };

    const res = NextResponse.redirect(new URL("/settings?connected=1", baseUrl));
    res.cookies.set(GOOGLE_COOKIE_NAME, JSON.stringify(payload), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch {
    return NextResponse.redirect(
      new URL("/settings?error=oauth_failed", baseUrl)
    );
  }
}
