// src/lib/work-utils.ts — pure helpers shared by server routes and client components.
export const TEAM_TZ = process.env.NEXT_PUBLIC_TEAM_TZ || "Asia/Kolkata";
export const CHECKIN_EVERY_SEC = 30 * 60;

/** "2026-12-12" for an instant, in the team timezone. */
export function dayKeyOf(date: Date | number, tz: string = TEAM_TZ): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Shift a "YYYY-MM-DD" key by n days (pure calendar math, no timezone involved). */
export function addDays(dayKey: string, n: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function tzOffsetMs(ts: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(ts);
  const g = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second"));
  return asUtc - Math.floor(ts / 1000) * 1000;
}

/** Epoch ms of 00:00 on that day in the team timezone (DST-safe). */
export function dayStartMs(dayKey: string, tz: string = TEAM_TZ): number {
  const [y, m, d] = dayKey.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  const first = guess - tzOffsetMs(guess, tz);
  return guess - tzOffsetMs(first, tz);
}

export interface SegLike {
  startedAt: string | Date;
  endedAt: string | Date | null;
  taskId?: string | null;
}
const ms = (v: string | Date) => +new Date(v);

/** Seconds of one segment that fall inside [fromMs, toMs]. A running segment ends at nowMs. */
export function overlapSec(seg: SegLike, fromMs: number, toMs: number, nowMs: number): number {
  const s = ms(seg.startedAt);
  const e = seg.endedAt ? ms(seg.endedAt) : nowMs;
  return Math.max(0, Math.round((Math.min(e, toMs) - Math.max(s, fromMs)) / 1000));
}

export function trackedSec(segs: SegLike[], fromMs: number, toMs: number, nowMs: number): number {
  return segs.reduce((sum, s) => sum + overlapSec(s, fromMs, toMs, nowMs), 0);
}

export function taskActualSec(segs: SegLike[], taskId: string, nowMs: number): number {
  return segs
    .filter((s) => s.taskId === taskId)
    .reduce((sum, s) => sum + overlapSec(s, 0, Infinity, nowMs), 0);
}

/** Where the next check-in window starts: the end of the last check-in, but never before today began. */
export function checkInCursorMs(lastWindowEnd: string | Date | null, dayStart: number): number {
  return Math.max(lastWindowEnd ? ms(lastWindowEnd) : 0, dayStart);
}

/** Tracked seconds not yet covered by a check-in. Paused time does not count. */
export function unloggedSec(segs: SegLike[], cursorMs: number, nowMs: number): number {
  return trackedSec(segs, cursorMs, nowMs, nowMs);
}
export const isCheckInDue = (unlogged: number) => unlogged >= CHECKIN_EVERY_SEC;
export const secUntilDue = (unlogged: number) => Math.max(0, CHECKIN_EVERY_SEC - unlogged);

export type Verdict = "NONE" | "UNDER" | "ON" | "OVER";
/** UNDER = finished faster than planned, OVER = took >25% longer than planned. */
export function estimateVerdict(estimateMin: number | null, actualSec: number): Verdict {
  if (!estimateMin) return "NONE";
  const ratio = actualSec / (estimateMin * 60);
  return ratio > 1.25 ? "OVER" : ratio < 0.75 ? "UNDER" : "ON";
}

export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}
export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}
