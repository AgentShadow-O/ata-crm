import { NextRequest, NextResponse } from "next/server";
import { check, db, must } from "@/lib/supabase";
import { addDays, dayKeyOf, dayStartMs, trackedSec } from "@/lib/work-utils";

export const dynamic = "force-dynamic";

const fail = (e: unknown, status = 500) =>
  NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status });

/** Drops undefined keys so a PATCH only touches the columns that were sent. */
const defined = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

const OPEN = ["TODO", "DOING", "BLOCKED"];

// Team members and categories are seeded by the SQL migration.
export async function GET(req: NextRequest) {
  try {
    const sb = db();
    // The Settings page only needs the team list.
    if (req.nextUrl.searchParams.get("members")) {
      return NextResponse.json({ members: must(await sb.from("TeamMember").select("*").order("name", { ascending: true })) });
    }
    const today = dayKeyOf(Date.now());
    const from = addDays(today, -29);

    // Tasks first: segments of still-open tasks are needed even when they are older than 30 days.
    const [members, categories, tasks, checkIns, reviews] = await Promise.all([
      sb.from("TeamMember").select("*").order("name", { ascending: true }),
      sb.from("WorkCategory").select("*").order("sortOrder", { ascending: true }),
      sb.from("WorkTask").select("*").or(`dayKey.gte.${from},status.in.(${OPEN.join(",")})`).order("sortOrder", { ascending: true }),
      sb.from("CheckIn").select("*").gte("dayKey", from).order("windowEnd", { ascending: false }),
      sb.from("DayReview").select("*").gte("dayKey", from),
    ]);
    const taskRows = must(tasks) as { id: string; status: string }[];
    const openIds = taskRows.filter((t) => OPEN.includes(t.status)).map((t) => t.id);
    const segFilter = [`dayKey.gte.${from}`, "endedAt.is.null", ...(openIds.length ? [`taskId.in.(${openIds.join(",")})`] : [])].join(",");
    const segments = must(await sb.from("TimeSegment").select("*").or(segFilter));

    // Optional extras: a missing table (migration not run yet) just means "none".
    const tpl = await sb.from("WorkTemplate").select("*").order("sortOrder", { ascending: true }).order("createdAt", { ascending: true });
    const callsRes = await sb.from("Activity").select("*", { count: "exact", head: true })
      .eq("type", "COLD_CALL").gte("occurredAt", new Date(dayStartMs(today)).toISOString());

    return NextResponse.json({
      serverNow: new Date(), today,
      members: must(members), categories: must(categories), tasks: taskRows,
      segments, checkIns: must(checkIns), reviews: must(reviews),
      templates: tpl.error ? [] : tpl.data,
      routinesReady: !tpl.error,
      callsToday: callsRes.error ? 0 : (callsRes.count ?? 0),
    });
  } catch (e) { return fail(e); }
}

const stop = async (memberId: string, now: Date) =>
  check(await db().rpc("work_stop", { p_member: memberId, p_now: now.toISOString() }));
const start = async (memberId: string, taskId: string, now: Date) =>
  check(await db().rpc("work_start", { p_member: memberId, p_task: taskId, p_now: now.toISOString(), p_day_key: dayKeyOf(now) }));
const endOpenSegments = async (taskId: string, now: Date) =>
  check(await db().from("TimeSegment").update({ endedAt: now.toISOString() }).eq("taskId", taskId).is("endedAt", null));

async function companyExists(id?: string | null) {
  if (!id) return false;
  const { data } = await db().from("Company").select("id").eq("id", id).maybeSingle();
  return Boolean(data);
}

async function create(memberId: string, b: { title?: string; categoryId?: string; estimateMin?: number; priority?: string; companyId?: string | null }, now: Date) {
  const title = String(b.title ?? "").trim().slice(0, 200);
  if (!title) throw new Error("Title required");
  return must(await db().from("WorkTask").insert({
    memberId, title, dayKey: dayKeyOf(now), categoryId: b.categoryId || null,
    companyId: (await companyExists(b.companyId)) ? b.companyId : null,
    estimateMin: Number(b.estimateMin) > 0 ? Math.round(Number(b.estimateMin)) : null,
    priority: b.priority || "SHOULD",
  }).select().single()) as { id: string; categoryId: string | null };
}

export async function POST(req: NextRequest) {
  try {
    const sb = db();
    const b = await req.json();
    const now = new Date();

    if (b.op === "add") {
      const t = await create(b.memberId, b, now);
      if (b.startNow) await start(b.memberId, t.id, now);
    } else if (b.op === "start") await start(b.memberId, b.taskId, now);
    else if (b.op === "stop") await stop(b.memberId, now);
    else if (b.op === "update") {
      const { status, slipReason } = b;
      if (status && !["TODO", "DONE", "BLOCKED", "DROPPED"].includes(status)) throw new Error("Bad status");
      if (status) await endOpenSegments(b.taskId, now);
      const patch = defined({ status, slipReason, ...(status ? { completedAt: status === "DONE" ? now.toISOString() : null } : {}) });
      if (Object.keys(patch).length) check(await sb.from("WorkTask").update(patch).eq("id", b.taskId));
    } else if (b.op === "roll") {
      // Copies an unfinished task to today or tomorrow; the original keeps its history.
      const t = must(await sb.from("WorkTask").select("*").eq("id", b.taskId).single()) as {
        id: string; memberId: string; title: string; categoryId: string | null; priority: string; status: string; estimateMin: number | null };
      if (["DONE", "DROPPED", "ROLLED_OVER"].includes(t.status)) return NextResponse.json({ ok: true });
      const segs = must(await sb.from("TimeSegment").select("*").eq("taskId", t.id)) as { startedAt: string; endedAt: string | null }[];
      const used = trackedSec(segs, 0, Infinity, now.getTime()) / 60;
      const today = dayKeyOf(now);
      await endOpenSegments(t.id, now);
      check(await sb.from("WorkTask").update({ status: "ROLLED_OVER" }).eq("id", t.id));
      check(await sb.from("WorkTask").insert({
        memberId: t.memberId, title: t.title, categoryId: t.categoryId, priority: t.priority,
        rolledFromId: t.id, dayKey: b.toToday ? today : addDays(today, 1),
        estimateMin: t.estimateMin ? Math.max(15, Math.round(t.estimateMin - used)) : null,
      }));
    } else if (b.op === "checkin") {
      const text = String(b.text ?? "").trim();
      if (text.length < 3) throw new Error("Write what you did");
      const dayKey = dayKeyOf(now);
      const { data: last } = await sb.from("CheckIn").select("windowEnd").eq("memberId", b.memberId).eq("dayKey", dayKey)
        .order("windowEnd", { ascending: false }).limit(1).maybeSingle();
      const cursor = Math.max(last ? new Date(last.windowEnd).getTime() : 0, dayStartMs(dayKey));
      const segs = must(await sb.from("TimeSegment").select("*").eq("memberId", b.memberId)
        .or(`endedAt.is.null,endedAt.gt.${new Date(cursor).toISOString()}`)) as { startedAt: string; endedAt: string | null }[];
      const task = b.taskId
        ? ((await sb.from("WorkTask").select("id,categoryId").eq("id", b.taskId).maybeSingle()).data as { id: string; categoryId: string | null } | null)
        : null;
      check(await sb.from("CheckIn").insert({
        memberId: b.memberId, taskId: task?.id ?? null, categoryId: task?.categoryId ?? null, dayKey, text,
        windowStart: new Date(cursor).toISOString(), windowEnd: now.toISOString(),
        trackedSec: trackedSec(segs, cursor, now.getTime(), now.getTime()),
        finished: !!b.finished, nextAction: b.next || "CONTINUE",
      }));
      if (b.finished && task) {
        await endOpenSegments(task.id, now);
        check(await sb.from("WorkTask").update({ status: "DONE", completedAt: now.toISOString() }).eq("id", task.id));
      }
      if (b.next === "STOP") await stop(b.memberId, now);
      else if (b.next?.startsWith("SWITCH:")) await start(b.memberId, b.next.slice(7), now);
      else if (b.next === "NEW") await start(b.memberId, (await create(b.memberId, { title: b.newTitle, categoryId: task?.categoryId ?? undefined }, now)).id, now);
    } else if (b.op === "addTemplate") {
      const title = String(b.title ?? "").trim().slice(0, 200);
      if (!title) throw new Error("Title required");
      check(await sb.from("WorkTemplate").insert({
        title, memberId: b.memberId || null, categoryId: b.categoryId || null,
        priority: ["MUST", "SHOULD", "NICE"].includes(b.priority) ? b.priority : "SHOULD",
        estimateMin: Number(b.estimateMin) > 0 ? Math.round(Number(b.estimateMin)) : null,
      }));
    } else if (b.op === "deleteTemplate") {
      check(await sb.from("WorkTemplate").delete().eq("id", b.id));
    } else if (b.op === "applyRoutine") {
      // Adds today's routine tasks for this person, skipping any already on today's list.
      const dayKey = dayKeyOf(now);
      const templates = must(await sb.from("WorkTemplate").select("*").eq("isActive", true)
        .or(`memberId.eq.${b.memberId},memberId.is.null`).order("sortOrder", { ascending: true }).order("createdAt", { ascending: true })) as
        { title: string; categoryId: string | null; priority: string; estimateMin: number | null }[];
      const have = new Set((must(await sb.from("WorkTask").select("title").eq("memberId", b.memberId).eq("dayKey", dayKey)) as { title: string }[])
        .map((t) => t.title.trim().toLowerCase()));
      const fresh = templates.filter((t) => !have.has(t.title.trim().toLowerCase()));
      if (fresh.length) {
        check(await sb.from("WorkTask").insert(fresh.map((t, i) => ({
          memberId: b.memberId, dayKey, title: t.title, categoryId: t.categoryId, priority: t.priority,
          estimateMin: t.estimateMin, sortOrder: i,
        }))));
      }
    } else if (b.op === "addMember") {
      const name = String(b.name ?? "").trim().slice(0, 40);
      if (!name) throw new Error("Name required");
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `member-${Date.now()}`;
      check(await sb.from("TeamMember").insert(defined({ name, slug, color: /^#[0-9a-f]{6}$/i.test(b.color ?? "") ? b.color : undefined })));
    } else if (b.op === "editMember") {
      const name = b.name === undefined ? undefined : String(b.name).trim().slice(0, 40);
      if (name === "") throw new Error("Name required");
      check(await sb.from("TeamMember").update(defined({ name, color: /^#[0-9a-f]{6}$/i.test(b.color ?? "") ? b.color : undefined })).eq("id", b.id));
    } else if (b.op === "category") {
      const name = String(b.name ?? "").trim();
      if (!name) throw new Error("Name required");
      check(await sb.from("WorkCategory").insert(defined({ name, color: b.color })));
    } else if (b.op === "edit") {
      const companyId = (await companyExists(b.companyId)) ? b.companyId : null;
      const categoryId = b.categoryId || null;
      check(await sb.from("WorkTask").update(defined({
        title: String(b.title).trim().slice(0, 200) || undefined,
        notes: b.notes || null, categoryId, companyId, priority: b.priority,
        estimateMin: Number(b.estimateMin) > 0 ? Math.round(Number(b.estimateMin)) : null,
      })).eq("id", b.taskId));
      check(await sb.from("TimeSegment").update({ categoryId }).eq("taskId", b.taskId));
    } else if (b.op === "delete") check(await sb.from("WorkTask").delete().eq("id", b.taskId));
    else if (b.op === "editCategory") {
      const patch = defined({ name: b.name?.trim() || undefined, color: b.color, isWaste: b.isWaste, isActive: b.isActive });
      if (Object.keys(patch).length) check(await sb.from("WorkCategory").update(patch).eq("id", b.id));
    } else if (b.op === "close") {
      await stop(b.memberId, now);
      check(await sb.from("DayReview").upsert(
        { memberId: b.memberId, dayKey: dayKeyOf(now), reflection: b.reflection ?? null, closedAt: now.toISOString() },
        { onConflict: "memberId,dayKey" }
      ));
    } else if (b.op === "reopen") check(await sb.from("DayReview").delete().eq("memberId", b.memberId).eq("dayKey", b.dayKey));
    else throw new Error("Unknown action");

    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e, 400); }
}
