import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { addDays, dayKeyOf, dayStartMs, trackedSec } from "@/lib/work-utils";

export const dynamic = "force-dynamic";
type Tx = Prisma.TransactionClient;
const fail = (e: unknown, status = 500) =>
  NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status });

const CATS = ["Cold calling:#5B7DB1", "Local SEO work:#6B8E4E", "Content / GEO:#7A5C9E", "Client delivery:#3F8F9B",
  "Meetings & calls:#D17A9B", "Admin & ops:#8C7B6B", "Research & learning:#A8873C", "Distracted / unplanned:#B4412F"];

async function seed() {
  if ((await prisma.teamMember.count()) >= 2) return;
  await prisma.teamMember.createMany({ skipDuplicates: true, data: [
    { name: "Antonio", slug: "antonio", color: "#2F6F6B" }, { name: "Arhan", slug: "arhan", color: "#C08A3E" }] });
  await prisma.workCategory.createMany({ skipDuplicates: true, data: CATS.map((c, i) => {
    const [name, color] = c.split(":");
    return { name, color, sortOrder: i, isWaste: name.startsWith("Distracted") };
  }) });
}

export async function GET() {
  try {
    await seed();
    const today = dayKeyOf(Date.now());
    const from = addDays(today, -29);
    const [members, categories, tasks, segments, checkIns, reviews] = await Promise.all([
      prisma.teamMember.findMany({ orderBy: { name: "asc" } }),
      prisma.workCategory.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.workTask.findMany({ where: { OR: [{ dayKey: { gte: from } }, { status: { in: ["TODO", "DOING", "BLOCKED"] } }] },
        orderBy: { sortOrder: "asc" } }),
      prisma.timeSegment.findMany({ where: { OR: [{ dayKey: { gte: from } }, { endedAt: null },
        { task: { status: { in: ["TODO", "DOING", "BLOCKED"] } } }] } }),
      prisma.checkIn.findMany({ where: { dayKey: { gte: from } }, orderBy: { windowEnd: "desc" } }),
      prisma.dayReview.findMany({ where: { dayKey: { gte: from } } }),
    ]);
    return NextResponse.json({ serverNow: new Date(), today, members, categories, tasks, segments, checkIns, reviews });
  } catch (e) { return fail(e); }
}

async function stop(tx: Tx, memberId: string, now: Date) {
  await tx.timeSegment.updateMany({ where: { memberId, endedAt: null }, data: { endedAt: now } });
  await tx.workTask.updateMany({ where: { memberId, status: "DOING" }, data: { status: "TODO" } });
}
async function start(tx: Tx, memberId: string, taskId: string, now: Date) {
  await stop(tx, memberId, now);
  const t = await tx.workTask.update({ where: { id: taskId, memberId }, data: { status: "DOING", completedAt: null } });
  await tx.timeSegment.create({ data: { memberId, taskId, categoryId: t.categoryId, dayKey: dayKeyOf(now), startedAt: now } });
}
async function create(tx: Tx, memberId: string, b: { title?: string; categoryId?: string; estimateMin?: number; priority?: string }, now: Date) {
  const title = String(b.title ?? "").trim().slice(0, 200);
  if (!title) throw new Error("Title required");
  return tx.workTask.create({ data: { memberId, title, dayKey: dayKeyOf(now), categoryId: b.categoryId || null,
    estimateMin: Number(b.estimateMin) > 0 ? Math.round(Number(b.estimateMin)) : null, priority: b.priority || "SHOULD" } });
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      if (b.op === "add") {
        const t = await create(tx, b.memberId, b, now);
        if (b.companyId && (await tx.company.findUnique({ where: { id: b.companyId } })))
          await tx.workTask.update({ where: { id: t.id }, data: { companyId: b.companyId } });
        if (b.startNow) await start(tx, b.memberId, t.id, now);
      } else if (b.op === "start") await start(tx, b.memberId, b.taskId, now);
      else if (b.op === "stop") await stop(tx, b.memberId, now);
      else if (b.op === "update") {
        const { status, slipReason } = b;
        if (status && !["TODO", "DONE", "BLOCKED", "DROPPED"].includes(status)) throw new Error("Bad status");
        if (status) await tx.timeSegment.updateMany({ where: { taskId: b.taskId, endedAt: null }, data: { endedAt: now } });
        await tx.workTask.update({ where: { id: b.taskId },
          data: { status, slipReason, ...(status ? { completedAt: status === "DONE" ? now : null } : {}) } });
      } else if (b.op === "roll") {
        // Copies an unfinished task to today or tomorrow; the original keeps its history.
        const t = await tx.workTask.findUniqueOrThrow({ where: { id: b.taskId }, include: { segments: true } });
        if (["DONE", "DROPPED", "ROLLED_OVER"].includes(t.status)) return;
        const used = trackedSec(t.segments, 0, Infinity, now.getTime()) / 60;
        const today = dayKeyOf(now);
        await tx.timeSegment.updateMany({ where: { taskId: t.id, endedAt: null }, data: { endedAt: now } });
        await tx.workTask.update({ where: { id: t.id }, data: { status: "ROLLED_OVER" } });
        await tx.workTask.create({ data: { memberId: t.memberId, title: t.title, categoryId: t.categoryId, priority: t.priority,
          rolledFromId: t.id, dayKey: b.toToday ? today : addDays(today, 1),
          estimateMin: t.estimateMin ? Math.max(15, Math.round(t.estimateMin - used)) : null } });
      } else if (b.op === "checkin") {
        const text = String(b.text ?? "").trim();
        if (text.length < 3) throw new Error("Write what you did");
        const dayKey = dayKeyOf(now);
        const last = await tx.checkIn.findFirst({ where: { memberId: b.memberId, dayKey }, orderBy: { windowEnd: "desc" } });
        const cursor = Math.max(last?.windowEnd.getTime() ?? 0, dayStartMs(dayKey));
        const segs = await tx.timeSegment.findMany({ where: { memberId: b.memberId, OR: [{ endedAt: null }, { endedAt: { gt: new Date(cursor) } }] } });
        const task = b.taskId ? await tx.workTask.findUnique({ where: { id: b.taskId } }) : null;
        await tx.checkIn.create({ data: { memberId: b.memberId, taskId: task?.id, categoryId: task?.categoryId, dayKey, text,
          windowStart: new Date(cursor), windowEnd: now, trackedSec: trackedSec(segs, cursor, now.getTime(), now.getTime()),
          finished: !!b.finished, nextAction: b.next || "CONTINUE" } });
        if (b.finished && task) {
          await tx.timeSegment.updateMany({ where: { taskId: task.id, endedAt: null }, data: { endedAt: now } });
          await tx.workTask.update({ where: { id: task.id }, data: { status: "DONE", completedAt: now } });
        }
        if (b.next === "STOP") await stop(tx, b.memberId, now);
        else if (b.next?.startsWith("SWITCH:")) await start(tx, b.memberId, b.next.slice(7), now);
        else if (b.next === "NEW") await start(tx, b.memberId, (await create(tx, b.memberId, { title: b.newTitle, categoryId: task?.categoryId ?? undefined }, now)).id, now);
      } else if (b.op === "category") {
        const name = String(b.name ?? "").trim();
        if (!name) throw new Error("Name required");
        await tx.workCategory.create({ data: { name, color: b.color } });
      } else if (b.op === "edit") {
        const companyId = b.companyId && (await tx.company.findUnique({ where: { id: b.companyId } })) ? b.companyId : null;
        const categoryId = b.categoryId || null;
        await tx.workTask.update({ where: { id: b.taskId }, data: { title: String(b.title).trim().slice(0, 200) || undefined,
          notes: b.notes || null, categoryId, companyId, priority: b.priority,
          estimateMin: Number(b.estimateMin) > 0 ? Math.round(Number(b.estimateMin)) : null } });
        await tx.timeSegment.updateMany({ where: { taskId: b.taskId }, data: { categoryId } });
      } else if (b.op === "delete") await tx.workTask.delete({ where: { id: b.taskId } });
      else if (b.op === "editCategory") {
        await tx.workCategory.update({ where: { id: b.id }, data: { name: b.name?.trim() || undefined, color: b.color, isWaste: b.isWaste, isActive: b.isActive } });
      } else if (b.op === "close") {
        await stop(tx, b.memberId, now);
        const key = { memberId: b.memberId, dayKey: dayKeyOf(now) };
        await tx.dayReview.upsert({ where: { memberId_dayKey: key }, create: { ...key, reflection: b.reflection }, update: { reflection: b.reflection, closedAt: now } });
      } else if (b.op === "reopen") await tx.dayReview.deleteMany({ where: { memberId: b.memberId, dayKey: b.dayKey } });
      else throw new Error("Unknown action");
    });
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e, 400); }
}
