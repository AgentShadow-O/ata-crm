"use client";
import React, { useState } from "react";
import type { Category, WorkTaskDto } from "@/lib/work-types";
import type { LeadRecord } from "@/lib/demo-data";
import type { Data } from "@/components/useWork";
import { dayStartMs, estimateVerdict, fmtDuration, taskActualSec, trackedSec } from "@/lib/work-utils";

type Send = (body: object) => Promise<boolean>;
const field = "bg-surface border border-line rounded-lg px-3 py-2 text-xs text-ink min-w-0";
const btn = "px-3 py-2 rounded-lg text-xs border border-line bg-surface hover:bg-subtle";

export function TaskEditor({ task, categories, leads, send, close }: { task: WorkTaskDto; categories: Category[]; leads: LeadRecord[]; send: Send; close: () => void }) {
  const [f, setF] = useState({ title: task.title, notes: task.notes ?? "", categoryId: task.categoryId ?? "", companyId: task.companyId ?? "", priority: task.priority, estimateMin: String(task.estimateMin ?? "") });
  const bind = (k: keyof typeof f) => ({ className: field, "aria-label": k, value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value }) });
  return (
    <form className="w-full flex flex-wrap gap-2" onKeyDown={(e) => e.key === "Escape" && close()}
      onSubmit={async (e) => { e.preventDefault(); if (await send({ op: "edit", taskId: task.id, ...f })) close(); }}>
      <input required autoFocus {...bind("title")} />
      <input placeholder="Notes" {...bind("notes")} />
      <input type="number" placeholder="Minutes" {...bind("estimateMin")} />
      <select {...bind("priority")}><option>MUST</option><option>SHOULD</option><option>NICE</option></select>
      <select {...bind("categoryId")}><option value="">Uncategorised</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <select {...bind("companyId")}><option value="">No link</option>{leads.map((l) => <option key={l.id} value={l.id}>{l.companyName}</option>)}</select>
      <button className={btn}>Save</button>
      <button type="button" className={`${btn} text-danger`} onClick={() => send({ op: "delete", taskId: task.id })}>Delete task</button>
    </form>
  );
}

export function Categories({ categories, send }: { categories: Category[]; send: Send }) {
  return (
    <details className="bento-card p-3 text-xs">
      <summary className="cursor-pointer">Manage categories</summary>
      {categories.map((c) => {
        const save = (patch: object) => send({ op: "editCategory", id: c.id, ...patch });
        return (
          <div key={c.id + c.name} className="flex flex-wrap items-center gap-2 mt-2">
            <input type="color" aria-label={`${c.name} colour`} defaultValue={c.color} onBlur={(e) => e.target.value !== c.color && save({ color: e.target.value })} />
            <input className={field} aria-label="Category name" defaultValue={c.name} onBlur={(e) => e.target.value !== c.name && save({ name: e.target.value })} />
            <label><input type="checkbox" checked={c.isWaste} onChange={(e) => save({ isWaste: e.target.checked })} /> Wasted time</label>
            <button className={btn} onClick={() => save({ isActive: !c.isActive })}>{c.isActive ? "Archive" : "Restore"}</button>
          </div>
        );
      })}
    </details>
  );
}

export function WrapUp({ data, now, memberId, send }: { data: Data; now: number; memberId: string; send: Send }) {
  const [text, setText] = useState("");
  const start = dayStartMs(data.today);
  const segs = data.segments.filter((s) => s.memberId === memberId);
  const tasks = data.tasks.filter((t) => t.memberId === memberId && t.dayKey === data.today);
  const tracked = trackedSec(segs, start, now, now);
  const logs = data.checkIns.filter((c) => c.memberId === memberId && c.dayKey === data.today).length;
  const over = tasks.filter((t) => estimateVerdict(t.estimateMin, taskActualSec(segs, t.id, now)) === "OVER");
  const waste = data.categories.filter((c) => c.isWaste).reduce((n, c) => n + trackedSec(segs.filter((s) => s.categoryId === c.id), start, now, now), 0);
  const top = data.categories.map((c) => ({ name: c.name, sec: trackedSec(segs.filter((s) => s.categoryId === c.id), start, now, now) })).sort((a, b) => b.sec - a.sec)[0];
  // Longest untracked stretch between 09:00 and 18:00 (only the part that has passed).
  let at = start + 9 * 3600e3, gap = 0;
  const end = Math.min(now, start + 18 * 3600e3);
  for (const s of [...segs].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const from = Date.parse(s.startedAt), to = s.endedAt ? Date.parse(s.endedAt) : now;
    if (to <= at || from >= end) continue;
    gap = Math.max(gap, from - at);
    at = to;
  }
  gap = Math.max(gap, end - at);
  const review = data.reviews.find((r) => r.memberId === memberId && r.dayKey === data.today);
  return (
    <details className="bento-card p-3 text-xs space-y-2">
      <summary className="cursor-pointer">{review ? "Day closed ✓" : "Wrap up the day"}</summary>
      <p>Tracked {fmtDuration(tracked)}, planned {fmtDuration(tasks.reduce((n, t) => n + (t.status === "ROLLED_OVER" ? 0 : t.estimateMin ?? 0), 0) * 60)}, done {tasks.filter((t) => t.status === "DONE").length}/{tasks.length}. Check-ins {logs} of {Math.floor(tracked / 1800)} expected.</p>
      <p>Longest untracked gap (9–6): {fmtDuration(gap / 1000)}. Top category: {top?.sec ? top.name : "none"}. Wasted: {fmtDuration(waste)}.</p>
      {over.map((t) => <p key={t.id} className="text-danger">{t.title}: took {fmtDuration(taskActualSec(segs, t.id, now))} vs {fmtDuration(t.estimateMin! * 60)} planned</p>)}
      <p className="text-muted">For each unfinished task below, pick why it slipped, then Tomorrow, Drop or leave it.</p>
      <textarea className={`${field} w-full`} aria-label="Reflection" placeholder="What would you do differently tomorrow? (optional)" defaultValue={review?.reflection ?? ""} onChange={(e) => setText(e.target.value)} />
      <button className={btn} onClick={() => send({ op: "close", memberId, reflection: text || review?.reflection })}>Close day</button>
      {review && <button className={btn} onClick={() => send({ op: "reopen", memberId, dayKey: data.today })}>Re-open</button>}
    </details>
  );
}
