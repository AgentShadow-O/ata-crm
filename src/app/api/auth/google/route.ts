import { NextResponse } from "next/server";
import { getGoogleAuthUrl, isGoogleOAuthConfigured } from "@/lib/google";

export async function GET() {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      new URL("/settings?error=missing_google_env", process.env.NEXTAUTH_URL ?? "http://localhost:3000")
    );
  }
  const url = getGoogleAuthUrl();
  return NextResponse.redirect(url);
}
