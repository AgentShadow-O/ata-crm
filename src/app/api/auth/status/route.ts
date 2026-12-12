import { NextResponse } from "next/server";
import {
  getStoredGoogleTokens,
  GOOGLE_COOKIE_NAME,
  isGoogleOAuthConfigured,
} from "@/lib/google";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const tokens = await getStoredGoogleTokens();
  return NextResponse.json({
    configured: isGoogleOAuthConfigured(),
    connected: Boolean(tokens?.access_token),
    email: tokens?.email ?? null,
  });
}

export async function DELETE() {
  try {
    await prisma.googleAccount.deleteMany({});
  } catch {
    // Ignore DB errors in offline mode
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(GOOGLE_COOKIE_NAME);
  return res;
}
