"use client";
import React, { useEffect, useState } from "react";
import { Pause, Play, Check, X } from "lucide-react";
import { useCrm } from "@/components/CrmProvider";
import { Insights } from "@/components/work/Insights";
import { TaskEditor, Categories, WrapUp } from "@/components/work/Extras";
import { Task, unlogged, useWork } from "@/components/useWork";
import { SLIP_REASONS, DAY_CAPACITY_MIN } from "@/lib/work-types";
import { addDays, dayStartMs, estimateVerdict, fmtClock, fmtDuration, taskActualSec, trackedSec, secUntilDue } from "@/lib/work-utils";

const field = "bg-surface border border-line rounded-lg px-3 py-2 text-xs text-ink min-w-0";
const btn = "px-3 py-2 rounded-lg text-xs border border-line bg-surface hover:bg-subtle";
const primary = "px-3 py-2 rounded-lg text-xs bg-accent text-white disabled:opacity-40";
const RANK = { MUST: 0, SHOULD: 1, NICE: 2 };

export default function WorkPage() {
  const { data, error, now, send } = useWork();
  const [me, setMe] = useState("");
  const [tab, setTab] = useState("");
  const [f, setF] = useState({ title: "", categoryId: "", estimateMin: "30", priority: "SHOULD", companyId: "" });
  const { leads } = useCrm();
  const [view, setView] = useState("board");
  const [day, setDay] = useState("");
  const [editing, setEditing] = useState("");
  const [anyway, setAnyway] = useState(false);
  const [log, setLog] = useState({ text: "", finished: false, next: "CONTINUE", newTitle: "" });
  useEffect(() => { try { const m = localStorage.getItem("ata.work.me") ?? ""; setMe(m); setTab(m); } catch {} }, []);
  const choose = (id: string) => { setMe(id); setTab(id); try { localStorage.setItem("ata.work.me", id); } catch {} };

  if (!data || !now) return <p className="text-sm text-muted">{error || "Loading…"}</p>;
  if (!data.members.some((m) => m.id === me))
    return (
      <div className="bento-card p-6 space-y-3">
        <h1 className="text-xl font-semibold">Who are you?</h1>
        <div className="flex gap-2">{data.members.map((m) => <button key={m.id} className={primary} onClick={() => choose(m.id)}>{m.name}</button>)}</div>
      </div>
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
  const loose = unlogged(segments, data.checkIns, tab, now);
  const planned = todays.filter((t) => t.status !== "DROPPED" && t.status !== "ROLLED_OVER").reduce((s, t) => s + (t.estimateMin ?? 0), 0);
  const tracked = trackedSec(segments.filter((s) => s.memberId === tab), dayStartMs(shown), dayStartMs(addDays(shown, 1)), now);
  const cat = (id: string | null) => categories.find((c) => c.id === id);
  const time = (d: string) => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  const add = async (startNow: boolean) => {
    if (f.title.trim() && (await send({ op: "add", memberId: tab, startNow, ...f }))) setF({ ...f, title: "" });
  };
  const submitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await send({ op: "checkin", memberId: tab, taskId: run?.taskId, ...log }))
      setLog({ text: "", finished: false, next: "CONTINUE", newTitle: "" });
  };

  const weekFrom = addDays(today, -6);
  const byCat = [...categories, { id: null, name: "Uncategorised", color: "#999" }].map((c) => ({
    ...c, sec: trackedSec(segments.filter((s) => s.memberId === tab && s.categoryId === c.id), dayStartMs(weekFrom), now, now),
  })).filter((c) => c.sec > 0);
  const maxCat = Math.max(1, ...byCat.map((c) => c.sec));
  const slips = SLIP_REASONS.map((r) => ({ ...r, n: tasks.filter((t) => t.slipReason === r.id && t.dayKey >= weekFrom).length })).filter((r) => r.n);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Daily Focus</h1>
        <div className="flex gap-2">
          {data.members.map((m) => <button key={m.id} className={tab === m.id ? primary : btn} onClick={() => { setTab(m.id); setView("board"); setAnyway(false); }}>{m.name}</button>)}
          <button className={view === "insights" ? primary : btn} onClick={() => setView(view === "insights" ? "board" : "insights")}>Insights</button>
          <button className={btn} onClick={() => choose("")}>Switch user</button>
        </div>
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
      {view === "insights" ? <Insights data={data} now={now} /> : (<>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button className={btn} aria-label="Previous day" onClick={() => setDay(addDays(shown, -1))}>◀</button>
        <input type="date" className={field} aria-label="Day" value={shown} min={addDays(today, -29)} max={addDays(today, 1)} onChange={(e) => setDay(e.target.value)} />
        <button className={btn} onClick={() => setDay("")}>Today</button>
        {tab !== me && !anyway && <span className="text-muted">Read-only. <button className="underline" onClick={() => setAnyway(true)}>Edit anyway</button></span>}
        {run && run.dayKey < today && <span className="text-danger">A timer has been running since {new Date(run.startedAt).toLocaleString("en-GB")}. Was that real? Pause it if not.</span>}
      </div>
      <p className={`text-xs font-mono-num ${planned > DAY_CAPACITY_MIN ? "text-danger" : "text-muted"}`}>
        Planned {fmtDuration(planned * 60)} of 8h. Tracked {fmtDuration(tracked)}. Done {todays.filter((t) => t.status === "DONE").length}/{todays.length}.
      </p>

      <div className="grid lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 space-y-3">
          {mine && (
            <div className="bento-card p-3 flex flex-wrap gap-2">
              <input className={`${field} flex-1`} placeholder="New task (Enter to add)" aria-label="Task title" value={f.title}
                onChange={(e) => setF({ ...f, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && add(false)} />
              <select className={field} aria-label="Category" value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>
                <option value="">Category</option>{categories.filter((c) => c.isActive).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select className={field} aria-label="Priority" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
                <option>MUST</option><option>SHOULD</option><option>NICE</option>
              </select>
              <input className={`${field} w-20`} type="number" min="5" step="5" aria-label="Estimated minutes" value={f.estimateMin} onChange={(e) => setF({ ...f, estimateMin: e.target.value })} />
              <select className={`${field} max-w-[160px]`} aria-label="Link to lead or client" value={f.companyId} onChange={(e) => setF({ ...f, companyId: e.target.value })}>
                <option value="">Link to lead/client</option>{leads.map((l) => <option key={l.id} value={l.id}>{l.companyName}</option>)}
              </select>
              <button className={btn} onClick={() => add(false)}>Add</button>
              <button className={primary} onClick={() => add(true)}>Start now</button>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const el = e.currentTarget; send({ op: "category", name: el.cat.value, color: el.color.value }).then((ok) => ok && el.reset()); }}>
                <input name="cat" className={field} placeholder="Add a category" aria-label="New category name" />
                <input name="color" type="color" defaultValue="#5b7db1" aria-label="Category colour" />
              </form>
            </div>
          )}
          {mine && stale.length > 0 && (
            <div className="bento-card p-3 flex items-center justify-between gap-2 text-xs">
              <span>{stale.length} unfinished from earlier days</span>
              <button className={primary} onClick={async () => { for (const t of stale) await send({ op: "roll", taskId: t.id, toToday: true }); }}>Bring all to today</button>
            </div>
          )}
          {mine && <Categories categories={categories} send={send} />}
          {mine && <WrapUp key={tab} data={data} now={now} memberId={tab} send={send} />}
          {todays.length === 0 && <p className="text-xs text-muted">No tasks for today yet.</p>}
          {todays.map((t) => {
            const sec = taskActualSec(segments, t.id, now);
            const running = run?.taskId === t.id;
            return (
              <div key={t.id} className="bento-card p-3 flex flex-wrap items-center gap-3 text-xs">
                {mine && open(t) && (
                  <button className={running ? primary : btn} aria-label={running ? "Pause" : "Start"}
                    onClick={() => {
                      if (running && loose >= 300) { setLog({ ...log, next: "STOP" }); document.getElementById("checkin")?.focus(); }
                      else send({ op: running ? "stop" : "start", memberId: tab, taskId: t.id });
                    }}>
                    {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  </button>
                )}
                <div className="flex-1 min-w-[140px]">
                  <div className={`font-semibold break-words ${t.status === "DONE" ? "line-through text-muted" : ""}`}>{t.title}</div>
                  <div className="text-muted">
                    <span style={{ color: cat(t.categoryId)?.color }}>● </span>{cat(t.categoryId)?.name ?? "Uncategorised"}, {t.priority.toLowerCase()}, {t.status.toLowerCase().replace("_", " ")}{t.companyId ? `, ${leads.find((l) => l.id === t.companyId)?.companyName ?? "linked"}` : ""}
                  </div>
                  {t.notes && <div className="text-muted break-words">{t.notes}</div>}
                  <div>
                  </div>
                </div>
                <span className={`font-mono-num ${estimateVerdict(t.estimateMin, sec) === "OVER" ? "text-danger" : "text-muted"}`}>
                  {fmtDuration(sec)}{t.estimateMin ? ` / ${fmtDuration(t.estimateMin * 60)}` : ""}
                </span>
                {mine && open(t) && (
                  <>
                    <button className={btn} aria-label="Mark done" onClick={() => send({ op: "update", taskId: t.id, status: "DONE" })}><Check className="w-3 h-3" /></button>
                    <select className={field} aria-label="Why did it slip?" value={t.slipReason ?? ""} onChange={(e) => send({ op: "update", taskId: t.id, slipReason: e.target.value || null })}>
                      <option value="">Why slipping?</option>{SLIP_REASONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                    </select>
                    <button className={btn} onClick={() => send({ op: "roll", taskId: t.id })}>Tomorrow</button>
                    <button className={btn} aria-label="Drop task" onClick={() => send({ op: "update", taskId: t.id, status: "DROPPED" })}><X className="w-3 h-3" /></button>
                  </>
                )}
                {mine && open(t) && <button className={btn} onClick={() => send({ op: "update", taskId: t.id, status: t.status === "BLOCKED" ? "TODO" : "BLOCKED" })}>{t.status === "BLOCKED" ? "Unblock" : "Block"}</button>}
                {mine && <button className={btn} onClick={() => setEditing(editing === t.id ? "" : t.id)}>Edit</button>}
                {editing === t.id && <TaskEditor task={t} categories={categories} leads={leads} send={send} close={() => setEditing("")} />}
                {mine && t.status === "DONE" && <button className={btn} onClick={() => send({ op: "update", taskId: t.id, status: "TODO" })}>Undo</button>}
              </div>
            );
          })}
        </div>

        <div className="space-y-3">
          {mine && (
            <form onSubmit={submitLog} className={`bento-card p-4 space-y-2 ${secUntilDue(loose) === 0 ? "!border-warn" : ""}`}>
              <h2 className="text-sm font-semibold">{secUntilDue(loose) === 0 ? "What did you do?" : `Next check-in in ${fmtClock(secUntilDue(loose))}`}</h2>
              <textarea id="checkin" required minLength={3} className={`${field} w-full`} aria-label="What did you do" placeholder="What did you do?" value={log.text}
                onChange={(e) => setLog({ ...log, text: e.target.value })} />
              <label className="flex gap-2 text-xs"><input type="checkbox" checked={log.finished}
                onChange={(e) => setLog({ ...log, finished: e.target.checked, next: e.target.checked ? "STOP" : "CONTINUE" })} />Finished the running task</label>
              <select className={`${field} w-full`} aria-label="What next" value={log.next} onChange={(e) => setLog({ ...log, next: e.target.value })}>
                {!log.finished && <option value="CONTINUE">Keep going</option>}
                {[...todays, ...stale].filter((t) => open(t) && t.id !== run?.taskId).map((t) => <option key={t.id} value={`SWITCH:${t.id}`}>Switch to: {t.title}</option>)}
                <option value="NEW">Start a new task</option><option value="STOP">Stop timer</option>
              </select>
              {log.next === "NEW" && <input required className={`${field} w-full`} aria-label="New task title" placeholder="New task title" value={log.newTitle} onChange={(e) => setLog({ ...log, newTitle: e.target.value })} />}
              <button className={primary}>Save log</button>
            </form>
          )}
          <div className="bento-card p-4 text-xs space-y-2">
            <h2 className="text-sm font-semibold">Log</h2>
            {data.checkIns.filter((c) => c.memberId === tab && c.dayKey === shown).map((c) => (
              <p key={c.id}><span className="font-mono-num text-muted">{time(c.windowStart === new Date(dayStartMs(today)).toISOString() ? c.windowEnd : c.windowStart)}–{time(c.windowEnd)}</span> {data.tasks.find((t) => t.id === c.taskId)?.title}: {c.text}</p>
            ))}
          </div>
          <div className="bento-card p-4 text-xs space-y-2">
            <h2 className="text-sm font-semibold">Last 7 days</h2>
            {byCat.length === 0 && <p className="text-muted">No tracked time yet.</p>}
            {byCat.map((c) => (
              <div key={c.name}>
                <div className="flex justify-between"><span>{c.name}</span><span className="font-mono-num">{fmtDuration(c.sec)}</span></div>
                <div className="h-2 rounded" style={{ width: `${(c.sec / maxCat) * 100}%`, background: c.color }} />
              </div>
            ))}
            {slips.map((r) => <div key={r.id} className="flex justify-between text-warn"><span>Slipped: {r.label}</span><span>{r.n}</span></div>)}
          </div>
        </div>
      </div>
      </>)}
    </div>
  );
}
