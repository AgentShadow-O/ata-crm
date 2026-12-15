export const PRIORITIES = ["MUST", "SHOULD", "NICE"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const STATUSES = ["TODO", "DOING", "DONE", "BLOCKED", "ROLLED_OVER", "DROPPED"] as const;
export type Status = (typeof STATUSES)[number];

export const SLIP_REASONS = [
  { id: "UNDERESTIMATED", label: "Underestimated it" },
  { id: "TOO_BIG", label: "Task was too big" },
  { id: "DISTRACTED", label: "Got distracted" },
  { id: "INTERRUPTIONS", label: "Interruptions / meetings" },
  { id: "BLOCKED", label: "Blocked / waiting on someone" },
  { id: "PRIORITY_CHANGED", label: "Priorities changed" },
  { id: "LOW_ENERGY", label: "Low energy" },
  { id: "OTHER", label: "Other" },
] as const;
export type SlipReason = (typeof SLIP_REASONS)[number]["id"];

export const DAY_CAPACITY_MIN = 480;

export interface Member { id: string; name: string; slug: string; color: string }
export interface Category { id: string; name: string; color: string; isWaste: boolean; isActive: boolean; sortOrder: number }
export interface WorkTaskDto {
  id: string; dayKey: string; memberId: string; title: string; notes: string | null;
  categoryId: string | null; priority: Priority; status: Status; estimateMin: number | null;
  companyId: string | null; rolledFromId: string | null; slipReason: SlipReason | null; slipNote: string | null;
  sortOrder: number; completedAt: string | null; createdAt: string;
}
export interface SegmentDto { id: string; memberId: string; taskId: string | null; categoryId: string | null; dayKey: string; startedAt: string; endedAt: string | null }
export interface CheckInDto {
  id: string; memberId: string; taskId: string | null; categoryId: string | null; dayKey: string;
  windowStart: string; windowEnd: string; trackedSec: number; text: string; finished: boolean; nextAction: string | null;
}
export interface TemplateDto { id: string; memberId: string | null; title: string; categoryId: string | null; priority: Priority; estimateMin: number | null; isActive: boolean }
export interface ReviewDto { id: string; memberId: string; dayKey: string; reflection: string | null; closedAt: string }

/** What GET /api/work/state returns. */
export interface WorkState {
  serverNow: string;            // ISO, used to correct client clock skew
  today: string;                // dayKey
  members: Member[];
  categories: Category[];
  tasks: WorkTaskDto[];         // today's tasks for BOTH members + stale open tasks from earlier days
  segments: SegmentDto[];       // today's segments for both + any running segment
  checkIns: CheckInDto[];       // today's check-ins for both
  reviews: ReviewDto[];         // today's closed-day marks
  templates: TemplateDto[];     // daily routine tasks
  routinesReady: boolean;       // false until the routines migration has been run
  callsToday: number;           // cold calls logged today, whole team
}
