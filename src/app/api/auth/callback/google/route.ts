import { NextRequest, NextResponse } from "next/server";
import { google } from "googleapis";
import {
  getGoogleOAuthClient,
  GOOGLE_COOKIE_NAME,
  StoredGoogleTokens,
} from "@/lib/google";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const baseUrl =
    process.env.NEXTAUTH_URL ??
    req.nextUrl.origin ??
    "http://localhost:3000";

  if (!code) {
    return NextResponse.redirect(new URL("/settings?error=no_code", baseUrl));
  }

  try {
    const client = getGoogleOAuthClient();
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    const oauth2 = google.oauth2({ version: "v2", auth: client });
    const userInfo = await oauth2.userinfo.get();
    const email = userInfo.data.email ?? "";

    const payload: StoredGoogleTokens = {
      access_token: tokens.access_token ?? "",
      refresh_token: tokens.refresh_token ?? undefined,
      expiry_date: tokens.expiry_date ?? undefined,
      email: email || undefined,
    };

    // Persist in Supabase GoogleAccount so all tabs & sessions remember the connected Gmail
    if (email && payload.access_token) {
      try {
        await prisma.googleAccount.upsert({
          where: { email },
          update: {
            accessToken: payload.access_token,
            refreshToken: payload.refresh_token ?? undefined,
            expiresAt: payload.expiry_date
              ? Math.floor(payload.expiry_date / 1000)
              : null,
            scope: tokens.scope ?? undefined,
          },
          create: {
            email,
            accessToken: payload.access_token,
            refreshToken: payload.refresh_token ?? undefined,
            expiresAt: payload.expiry_date
              ? Math.floor(payload.expiry_date / 1000)
              : null,
            scope: tokens.scope ?? undefined,
          },
        });
      } catch {
        // Cookie still persists if DB is unreachable
      }
    }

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
