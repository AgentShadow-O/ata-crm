import { NextRequest, NextResponse } from "next/server";
import { getGoogleAuthUrl, isGoogleOAuthConfigured } from "@/lib/google";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      new URL("/settings?error=missing_google_env", origin)
    );
  }
  const url = getGoogleAuthUrl(origin);
  return NextResponse.redirect(url);
}
