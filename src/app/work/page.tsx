"use client";
import React, { useEffect, useRef, useState } from "react";
import { BarChart3, Check, ChevronDown, ChevronLeft, ChevronUp, Pause, Play } from "lucide-react";
import { useCrm } from "@/components/CrmProvider";
import { Insights } from "@/components/work/Insights";
import { TaskEditor, Categories, WrapUp, Routine, CrmPlan } from "@/components/work/Extras";
import { Task, unlogged, useWork } from "@/components/useWork";
import { Button, EmptyState, PageHeader, Panel, Progress, Segmented, Status, inputClass } from "@/components/ui";
import { SLIP_REASONS } from "@/lib/work-types";
import { addDays, dayStartMs, estimateVerdict, fmtClock, fmtDuration, taskActualSec, trackedSec, secUntilDue } from "@/lib/work-utils";

const RANK = { MUST: 0, SHOULD: 1, NICE: 2 };
const PRIORITY_LABEL = { MUST: "Must", SHOULD: "Should", NICE: "Nice" };
const STATUS_VIEW = {
  TODO: { tone: "neutral", label: "To do" },
  DOING: { tone: "accent", label: "Doing" },
  DONE: { tone: "ok", label: "Done" },
  BLOCKED: { tone: "warn", label: "Blocked" },
  ROLLED_OVER: { tone: "neutral", label: "Rolled over" },
  DROPPED: { tone: "danger", label: "Dropped" },
} as const;

/** "Call Acme 30m !must #cold": estimate, priority and category typed inline. */
function parseQuick(text: string, categories: { id: string; name: string; isActive: boolean }[]) {
  let estimateMin: number | undefined;
  let priority: string | undefined;
  let categoryId: string | undefined;
  let title = text
    .replace(/(?:^|\s)!(must|should|nice)\b/i, (_, p: string) => { priority = p.toUpperCase(); return " "; })
    .replace(/(?:^|\s)#([\w-]+)/, (m, c: string) => {
      const cat = categories.find((x) => x.isActive && x.name.toLowerCase().startsWith(c.toLowerCase()));
      if (!cat) return m;
      categoryId = cat.id;
      return " ";
    })
    .replace(/(?:^|\s)(\d+(?:\.\d+)?)\s?(h|hr|hrs|m|min|mins)\b/i, (_, n: string, u: string) => {
      estimateMin = /^h/i.test(u) ? Math.round(parseFloat(n) * 60) : Math.round(parseFloat(n));
      return " ";
    });
  title = title.replace(/\s+/g, " ").trim();
  return { title, estimateMin, priority, categoryId };
}

/** Category colour comes from the database; no category falls back to a neutral token. */
function Dot({ color }: { color?: string }) {
  return <span aria-hidden className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-line-strong align-middle" style={{ backgroundColor: color }} />;
}

export default function WorkPage() {
  const { data, error, now, send } = useWork();
  const [me, setMe] = useState("");
  const [tab, setTab] = useState("");
  const [f, setF] = useState({ title: "", categoryId: "", estimateMin: "30", priority: "SHOULD", companyId: "" });
  const { leads, settings } = useCrm();
  const [autoRoutine, setAutoRoutineState] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const autoDone = useRef("");
  const capacityMin = settings.dayCapacityHours * 60;
  const [view, setView] = useState("board");
  const [day, setDay] = useState("");
  const [editing, setEditing] = useState("");
  const [more, setMore] = useState("");
  const [anyway, setAnyway] = useState(false);
  const [log, setLog] = useState({ text: "", finished: false, next: "CONTINUE", newTitle: "" });
  useEffect(() => { try { const m = localStorage.getItem("ata.work.me") ?? ""; setMe(m); setTab(m); setAutoRoutineState(localStorage.getItem("ata.work.auto") === "1"); } catch {} }, []);
  const setAutoRoutine = (v: boolean) => { setAutoRoutineState(v); try { localStorage.setItem("ata.work.auto", v ? "1" : "0"); } catch {} };
  // "n" jumps to the new-task box (unless you are already typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "n" || e.key === "N") { e.preventDefault(); titleRef.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const choose = (id: string) => { setMe(id); setTab(id); try { localStorage.setItem("ata.work.me", id); } catch {} };

  // Add the routine automatically on an empty day, once per person per day.
  useEffect(() => {
    if (!data || !autoRoutine || !me || !data.routinesReady || data.templates.length === 0) return;
    const key = `${me}:${data.today}`;
    if (autoDone.current === key) return;
    autoDone.current = key;
    if (!data.tasks.some((t) => t.memberId === me && t.dayKey === data.today)) void send({ op: "applyRoutine", memberId: me });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, autoRoutine, me]);

  // The running timer shows in the browser tab so you can see it from any other tab.
  useEffect(() => {
    if (!data || !now) return;
    const seg = data.segments.find((x) => x.memberId === me && !x.endedAt);
    const task = data.tasks.find((x) => x.id === seg?.taskId);
    if (!seg) { document.title = "Focus · ATA Consulting CRM"; return; }
    const sec = task ? taskActualSec(data.segments, task.id, now) : (now - Date.parse(seg.startedAt)) / 1000;
    document.title = `${fmtClock(sec)} ${task?.title ?? "Timer running"}`;
    return () => { document.title = "ATA Consulting CRM"; };
  }, [data, now, me]);

  if (!data || !now) return <p className="text-sm text-muted">{error || "Loading…"}</p>;
  if (!data.members.some((m) => m.id === me))
    return (
      <Panel title="Who are you?" className="max-w-md">
        <div className="flex gap-2">{data.members.map((m) => <Button key={m.id} onClick={() => choose(m.id)}>{m.name}</Button>)}</div>
      </Panel>
    );

  const { today, segments, categories } = data;
  const mine = (tab === me || anyway) && (!day || day === today);
  const shown = day || today;
  const tasks = data.tasks.filter((t) => t.memberId === tab);
  const todays = tasks.filter((t) => t.dayKey === shown)
    .sort((a, b) => Number(a.status !== "DOING" && a.status !== "TODO") - Number(b.status !== "DOING" && b.status !== "TODO") || RANK[a.priority] - RANK[b.priority]);
  const open = (t: Task) => ["TODO", "DOING", "BLOCKED"].includes(t.status);
  const stale = tasks.filter((t) => t.dayKey < today && open(t));
  const run = segments.find((s) => s.memberId === tab && !s.endedAt);
  const runTask = data.tasks.find((t) => t.id === run?.taskId);
  const runSec = runTask ? taskActualSec(segments, runTask.id, now) : run ? (now - Date.parse(run.startedAt)) / 1000 : 0;
  const runOver = estimateVerdict(runTask?.estimateMin ?? null, runSec) === "OVER";
  const loose = unlogged(segments, data.checkIns, tab, now);
  const due = secUntilDue(loose) === 0;
  const planned = todays.filter((t) => t.status !== "DROPPED" && t.status !== "ROLLED_OVER").reduce((s, t) => s + (t.estimateMin ?? 0), 0);
  const tracked = trackedSec(segments.filter((s) => s.memberId === tab), dayStartMs(shown), dayStartMs(addDays(shown, 1)), now);
  const cat = (id: string | null) => categories.find((c) => c.id === id);
  const company = (id: string | null) => (id ? leads.find((l) => l.id === id)?.companyName ?? "linked" : "");
  const time = (d: string) => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  const add = async (startNow: boolean) => {
    const q = parseQuick(f.title, categories);
    if (!q.title) return;
    const body = { ...f, title: q.title, ...(q.estimateMin ? { estimateMin: String(q.estimateMin) } : {}), ...(q.priority ? { priority: q.priority } : {}), ...(q.categoryId ? { categoryId: q.categoryId } : {}) };
    if (await send({ op: "add", memberId: tab, startNow, ...body })) setF({ ...f, title: "" });
  };
  const submitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await send({ op: "checkin", memberId: tab, taskId: run?.taskId, ...log }))
      setLog({ text: "", finished: false, next: "CONTINUE", newTitle: "" });
  };
  // With 5+ unlogged minutes, pausing goes through the check-in form first.
  const pause = (taskId: string | null) => {
    if (loose >= 300) { setLog({ ...log, next: "STOP" }); document.getElementById("checkin")?.focus(); }
    else send({ op: "stop", memberId: tab, taskId });
  };

  const weekFrom = addDays(today, -6);
  const byCat = [...categories, { id: null, name: "Uncategorised", color: undefined }].map((c) => ({
    ...c, sec: trackedSec(segments.filter((s) => s.memberId === tab && s.categoryId === c.id), dayStartMs(weekFrom), now, now),
  })).filter((c) => c.sec > 0);
  const maxCat = Math.max(1, ...byCat.map((c) => c.sec));
  const slips = SLIP_REASONS.map((r) => ({ ...r, n: tasks.filter((t) => t.slipReason === r.id && t.dayKey >= weekFrom).length })).filter((r) => r.n);
  const logged = data.checkIns.filter((c) => c.memberId === tab && c.dayKey === shown);

  const renderTask = (t: Task) => {
    const sec = taskActualSec(segments, t.id, now);
    const running = run?.taskId === t.id;
    const expanded = more === t.id;
    const status = STATUS_VIEW[t.status];
    return (
      <li key={t.id} className={`px-4 py-2.5 sm:px-5 sm:py-2 ${running ? "bg-accent-soft" : "hover:bg-subtle/60"}`}>
        <div className="flex min-h-[40px] flex-wrap items-center gap-3">
          <div className="w-7 shrink-0 max-sm:w-9">
            {mine && open(t) && (
              <Button size="sm" className="w-7 !px-0 max-sm:w-9" aria-label={running ? "Pause" : "Start"}
                onClick={() => (running ? pause(t.id) : send({ op: "start", memberId: tab, taskId: t.id }))}>
                {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </Button>
            )}
          </div>
          <div className="min-w-0 flex-1 sm:min-w-[160px] max-sm:basis-[calc(100%-3rem)]">
            <div className={`break-words text-sm font-medium ${t.status === "DONE" ? "text-muted line-through" : ""}`}>{t.title}</div>
            <div className="truncate text-xs text-muted" title={t.notes ?? undefined}>
              <Dot color={cat(t.categoryId)?.color} />
              {cat(t.categoryId)?.name ?? "Uncategorised"} · <span className={t.priority === "MUST" ? "font-medium text-ink" : ""}>{PRIORITY_LABEL[t.priority]}</span> · <Status tone={status.tone}>{status.label}</Status>
              {t.companyId ? ` · ${company(t.companyId)}` : ""}
              {t.slipReason ? ` · Slipped: ${SLIP_REASONS.find((r) => r.id === t.slipReason)?.label}` : ""}
              {t.notes ? ` · ${t.notes}` : ""}
            </div>
          </div>
          <span className={`tabular w-28 shrink-0 text-right text-xs max-sm:ml-12 max-sm:w-auto max-sm:flex-1 max-sm:text-left ${estimateVerdict(t.estimateMin, sec) === "OVER" ? "text-danger" : "text-muted"}`}>
            {fmtDuration(sec)}{t.estimateMin ? ` / ${fmtDuration(t.estimateMin * 60)}` : ""}
          </span>
          <div className="flex w-[72px] shrink-0 justify-end max-sm:w-auto">
            {mine && open(t) && (
              <Button size="sm" aria-label="Mark done" onClick={() => send({ op: "update", taskId: t.id, status: "DONE" })}>
                <Check className="h-3.5 w-3.5" />Done
              </Button>
            )}
            {mine && t.status === "DONE" && <Button size="sm" variant="ghost" onClick={() => send({ op: "update", taskId: t.id, status: "TODO" })}>Undo</Button>}
          </div>
          <div className="flex w-[68px] shrink-0 justify-end max-sm:w-auto">
            {(mine || t.notes) && (
              <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={() => { setMore(expanded ? "" : t.id); setEditing(""); }}>
                More{expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </Button>
            )}
          </div>
        </div>
        {expanded && (
          <div className="space-y-2 pb-2 pt-2 sm:pl-10">
            {t.notes && <p className="break-words text-sm text-muted">{t.notes}</p>}
            {mine && (
              <div className="flex flex-wrap items-center gap-2">
                {open(t) && (
                  <>
                    <select className={`${inputClass} w-52`} aria-label="Why did it slip?" value={t.slipReason ?? ""} onChange={(e) => send({ op: "update", taskId: t.id, slipReason: e.target.value || null })}>
                      <option value="">Why slipping?</option>{SLIP_REASONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                    </select>
                    <Button size="sm" onClick={() => send({ op: "roll", taskId: t.id })}>Tomorrow</Button>
                    <Button size="sm" onClick={() => send({ op: "update", taskId: t.id, status: t.status === "BLOCKED" ? "TODO" : "BLOCKED" })}>{t.status === "BLOCKED" ? "Unblock" : "Block"}</Button>
                    <Button size="sm" variant="danger" aria-label="Drop task" onClick={() => send({ op: "update", taskId: t.id, status: "DROPPED" })}>Drop</Button>
                  </>
                )}
                <Button size="sm" aria-expanded={editing === t.id} onClick={() => setEditing(editing === t.id ? "" : t.id)}>Edit</Button>
              </div>
            )}
            {mine && editing === t.id && <TaskEditor task={t} categories={categories} leads={leads} send={send} close={() => setEditing("")} />}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Focus"
        meta={view === "insights" ? undefined : (
          <span className="tabular">
            <span className={planned > capacityMin ? "text-danger" : ""}>Planned {fmtDuration(planned * 60)} of {settings.dayCapacityHours}h</span>
            {" · "}Tracked {fmtDuration(tracked)}{" · "}Done {todays.filter((t) => t.status === "DONE").length}/{todays.length}
            {" · "}<span title="Cold calls logged by the team today">Calls {data.callsToday}/{settings.dailyCallTarget}</span>
          </span>
        )}
        actions={
          <>
            <Segmented label="Person" value={tab} options={data.members.map((m) => ({ value: m.id, label: m.name }))}
              onChange={(id) => { setTab(id); setView("board"); setAnyway(false); setMore(""); setEditing(""); }} />
            <Button className={view === "insights" ? "!bg-accent-soft !text-accent" : ""} aria-pressed={view === "insights"} onClick={() => setView(view === "insights" ? "board" : "insights")}>
              <BarChart3 className="h-4 w-4" />Insights
            </Button>
            <Button variant="ghost" onClick={() => choose("")}>Switch user</Button>
          </>
        }
      />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {view === "insights" ? <Insights data={data} now={now} /> : (<>
        <div className="flex flex-wrap items-center gap-2">
          <Button className="w-9 !px-0" aria-label="Previous day" onClick={() => setDay(addDays(shown, -1))}><ChevronLeft className="h-4 w-4" /></Button>
          <input type="date" className={inputClass} aria-label="Day" value={shown} min={addDays(today, -29)} max={addDays(today, 1)} onChange={(e) => setDay(e.target.value)} />
          <Button onClick={() => setDay("")}>Today</Button>
          {tab !== me && !anyway && <span className="text-sm text-muted">Read-only. <button type="button" className="text-accent underline" onClick={() => setAnyway(true)}>Edit anyway</button></span>}
        </div>

        <div className="grid items-start gap-4 lg:grid-cols-3">
          <Panel className={`${mine ? "lg:col-span-2" : "lg:col-span-3"} ${run ? "!border-accent" : ""}`}>
            {run ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <Status tone="accent">Running since {time(run.startedAt)}</Status>
                    <div className="mt-1 break-words text-xl font-semibold">{runTask?.title ?? "Timer running"}</div>
                    <div className="mt-0.5 text-sm text-muted">
                      <Dot color={cat(run.categoryId)?.color} />
                      {cat(run.categoryId)?.name ?? "Uncategorised"}{runTask?.companyId ? ` · ${company(runTask.companyId)}` : ""}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`tabular text-3xl font-semibold ${runOver ? "text-danger" : ""}`}>{fmtClock(runSec)}</div>
                    <div className="tabular text-xs text-muted">{runTask?.estimateMin ? `of ${fmtDuration(runTask.estimateMin * 60)} estimated` : "No estimate"}</div>
                  </div>
                </div>
                {runTask?.estimateMin ? <Progress pct={(100 * runSec) / (runTask.estimateMin * 60)} tone={runOver ? "danger" : "accent"} /> : null}
                {run.dayKey < today && <p className="text-sm text-danger">A timer has been running since {new Date(run.startedAt).toLocaleString("en-GB")}. Was that real? Pause it if not.</p>}
                {mine && (
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => pause(run.taskId)}><Pause className="h-4 w-4" />Pause timer</Button>
                    {runTask && (
                      <>
                        <Button onClick={() => send({ op: "update", taskId: runTask.id, status: "DONE" })}><Check className="h-4 w-4" />Done</Button>
                        {[...todays, ...stale].some((t) => open(t) && t.id !== runTask.id) && (
                          <Button variant="primary" onClick={async () => {
                            const next = [...todays, ...stale].find((t) => open(t) && t.id !== runTask.id);
                            if (await send({ op: "update", taskId: runTask.id, status: "DONE" }) && next) await send({ op: "start", memberId: tab, taskId: next.id });
                          }}><Check className="h-4 w-4" />Done, start next</Button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <EmptyState title="No timer running" body={mine ? "Start a task below, or add one and start it." : undefined} />
            )}
          </Panel>

          {mine && (
            <form onSubmit={submitLog} className={`min-w-0 ${!run && !due ? "max-lg:hidden" : ""}`}>
              <Panel className={`h-full ${due ? "!border-warn-bar" : ""}`}
                title={due ? "What did you do?" : <>Next check-in in <span className="tabular">{fmtClock(secUntilDue(loose))}</span></>}
                actions={due ? <Status tone="warn">Log due</Status> : undefined}>
                <div className="space-y-2">
                  <textarea id="checkin" required minLength={3} rows={3} className={`${inputClass} !h-auto w-full py-2`} aria-label="What did you do" placeholder="What did you do?" value={log.text}
                    onChange={(e) => setLog({ ...log, text: e.target.value })} />
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-accent" checked={log.finished}
                    onChange={(e) => setLog({ ...log, finished: e.target.checked, next: e.target.checked ? "STOP" : "CONTINUE" })} />Finished the running task</label>
                  <select className={`${inputClass} w-full`} aria-label="What next" value={log.next} onChange={(e) => setLog({ ...log, next: e.target.value })}>
                    {!log.finished && <option value="CONTINUE">Keep going</option>}
                    {[...todays, ...stale].filter((t) => open(t) && t.id !== run?.taskId).map((t) => <option key={t.id} value={`SWITCH:${t.id}`}>Switch to: {t.title}</option>)}
                    <option value="NEW">Start a new task</option><option value="STOP">Stop timer</option>
                  </select>
                  {log.next === "NEW" && <input required className={`${inputClass} w-full`} aria-label="New task title" placeholder="New task title" value={log.newTitle} onChange={(e) => setLog({ ...log, newTitle: e.target.value })} />}
                  <Button type="submit" variant="primary" className="w-full">Save log</Button>
                </div>
              </Panel>
            </form>
          )}
        </div>

        {mine && (
          <div className="grid grid-cols-6 gap-2 rounded-lg border border-line bg-surface p-3 sm:flex sm:flex-wrap sm:items-center">
            <input ref={titleRef} className={`${inputClass} flex-1 basis-56 max-sm:col-span-6`} placeholder="New task, e.g. Call Acme 30m !must #cold" title="Type 30m or 1h for the estimate, !must / !nice for priority, #cold to pick a category. Press N anywhere to jump here." aria-label="Task title" value={f.title}
              onChange={(e) => setF({ ...f, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && add(false)} />
            <select className={`${inputClass} w-36 max-sm:col-span-3 max-sm:w-full`} aria-label="Category" value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>
              <option value="">Category</option>{categories.filter((c) => c.isActive).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className={`${inputClass} w-24 max-sm:col-span-3 max-sm:w-full`} aria-label="Priority" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
              <option value="MUST">Must</option><option value="SHOULD">Should</option><option value="NICE">Nice</option>
            </select>
            <input className={`${inputClass} tabular w-20 max-sm:col-span-2 max-sm:w-full`} type="number" min="5" step="5" aria-label="Estimated minutes" title="Estimated minutes" value={f.estimateMin} onChange={(e) => setF({ ...f, estimateMin: e.target.value })} />
            <select className={`${inputClass} w-44 max-sm:col-span-4 max-sm:w-full`} aria-label="Link to lead or client" value={f.companyId} onChange={(e) => setF({ ...f, companyId: e.target.value })}>
              <option value="">Link to lead/client</option>{leads.map((l) => <option key={l.id} value={l.id}>{l.companyName}</option>)}
            </select>
            <Button className="max-sm:col-span-2" onClick={() => add(false)}>Add</Button>
            <Button variant="primary" className="max-sm:col-span-4" onClick={() => add(true)}><Play className="h-4 w-4" />Start now</Button>
          </div>
        )}

        {mine && shown === today && <CrmPlan leads={leads} tasks={data.tasks.filter((t) => t.memberId === tab && t.dayKey === today)} send={send} memberId={tab} categories={categories} />}

        {mine && stale.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-5 py-2">
            <Status tone="warn">{stale.length} unfinished from earlier days</Status>
            <Button size="sm" onClick={async () => { for (const t of stale) await send({ op: "roll", taskId: t.id, toToday: true }); }}>Bring all to today</Button>
          </div>
        )}

        <div className="grid items-start gap-4 lg:grid-cols-3">
          <div className="min-w-0 space-y-4 lg:col-span-2">
            <Panel title="Tasks" flush>
              {todays.length === 0
                ? <EmptyState title={shown === today ? "No tasks for today yet" : "No tasks on this day"} />
                : <ul className="divide-y divide-line">{todays.map(renderTask)}</ul>}
            </Panel>
            {mine && <WrapUp key={tab} data={data} now={now} memberId={tab} send={send} />}
            {mine && <Routine data={data} memberId={tab} send={send} auto={autoRoutine} setAuto={setAutoRoutine} />}
            {mine && <Categories categories={categories} send={send} />}
          </div>

          <div className="min-w-0 space-y-4">
            <Panel title="Log">
              {logged.length === 0 && <p className="text-sm text-muted">No check-ins yet.</p>}
              <ul className="space-y-3">
                {logged.map((c) => (
                  <li key={c.id}>
                    <div className="tabular text-xs text-muted">{time(c.windowStart === new Date(dayStartMs(today)).toISOString() ? c.windowEnd : c.windowStart)}–{time(c.windowEnd)}{c.taskId ? ` · ${data.tasks.find((t) => t.id === c.taskId)?.title ?? ""}` : ""}</div>
                    <p className="break-words text-sm">{c.text}</p>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Last 7 days">
              <div className="space-y-3">
                {byCat.length === 0 && <p className="text-sm text-muted">No tracked time yet.</p>}
                {byCat.map((c) => (
                  <div key={c.name}>
                    <div className="flex justify-between gap-2 text-xs"><span className="truncate">{c.name}</span><span className="tabular text-muted">{fmtDuration(c.sec)}</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-subtle">
                      <div className="h-full bg-line-strong" style={{ width: `${(c.sec / maxCat) * 100}%`, backgroundColor: c.color }} />
                    </div>
                  </div>
                ))}
                {slips.map((r) => <div key={r.id} className="flex justify-between"><Status tone="warn">Slipped: {r.label}</Status><span className="tabular text-xs text-muted">{r.n}</span></div>)}
              </div>
            </Panel>
          </div>
        </div>
      </>)}
    </div>
  );
}
