"use client";
import React, { useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import type { Category, WorkTaskDto } from "@/lib/work-types";
import type { LeadRecord } from "@/lib/demo-data";
import type { Data } from "@/components/useWork";
import { Button, inputClass } from "@/components/ui";
import { dayStartMs, estimateVerdict, fmtDuration, taskActualSec, trackedSec } from "@/lib/work-utils";

type Send = (body: object) => Promise<boolean>;

/** A <details> that looks like a Panel. */
function Disclosure({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <details className="group min-w-0 rounded-lg border border-line bg-surface">
      <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-2 px-5 text-base font-semibold [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="h-4 w-4 text-muted group-open:rotate-90" />
        {title}
      </summary>
      <div className="space-y-4 border-t border-line p-5">{children}</div>
    </details>
  );
}

export function TaskEditor({ task, categories, leads, send, close }: { task: WorkTaskDto; categories: Category[]; leads: LeadRecord[]; send: Send; close: () => void }) {
  const [f, setF] = useState({ title: task.title, notes: task.notes ?? "", categoryId: task.categoryId ?? "", companyId: task.companyId ?? "", priority: task.priority, estimateMin: String(task.estimateMin ?? "") });
  const bind = (k: keyof typeof f) => ({ className: `${inputClass} w-full`, "aria-label": k, value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value }) });
  return (
    <form className="grid w-full gap-2 sm:grid-cols-2 lg:grid-cols-3" onKeyDown={(e) => e.key === "Escape" && close()}
      onSubmit={async (e) => { e.preventDefault(); if (await send({ op: "edit", taskId: task.id, ...f })) close(); }}>
      <input required autoFocus {...bind("title")} />
      <input placeholder="Notes" {...bind("notes")} />
      <input type="number" placeholder="Minutes" {...bind("estimateMin")} />
      <select {...bind("priority")}><option value="MUST">Must</option><option value="SHOULD">Should</option><option value="NICE">Nice</option></select>
      <select {...bind("categoryId")}><option value="">Uncategorised</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <select {...bind("companyId")}><option value="">No link</option>{leads.map((l) => <option key={l.id} value={l.id}>{l.companyName}</option>)}</select>
      <div className="flex justify-between gap-2 sm:col-span-2 lg:col-span-3">
        <Button type="submit" size="sm">Save</Button>
        <Button size="sm" variant="danger" onClick={() => send({ op: "delete", taskId: task.id })}>Delete task</Button>
      </div>
    </form>
  );
}

export function Categories({ categories, send }: { categories: Category[]; send: Send }) {
  return (
    <Disclosure title="Manage categories">
      <div className="space-y-2">
        {categories.map((c) => {
          const save = (patch: object) => send({ op: "editCategory", id: c.id, ...patch });
          return (
            <div key={c.id + c.name} className="flex flex-wrap items-center gap-2">
              <input type="color" className="h-7 w-9 shrink-0" aria-label={`${c.name} colour`} defaultValue={c.color} onBlur={(e) => e.target.value !== c.color && save({ color: e.target.value })} />
              <input className={`${inputClass} flex-1 basis-40`} aria-label="Category name" defaultValue={c.name} onBlur={(e) => e.target.value !== c.name && save({ name: e.target.value })} />
              <label className="flex items-center gap-1.5 text-xs text-muted"><input type="checkbox" className="accent-accent" checked={c.isWaste} onChange={(e) => save({ isWaste: e.target.checked })} />Wasted time</label>
              <Button size="sm" variant="ghost" className="w-20" onClick={() => save({ isActive: !c.isActive })}>{c.isActive ? "Archive" : "Restore"}</Button>
            </div>
          );
        })}
      </div>
      <form className="flex flex-wrap items-center gap-2 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); const el = e.currentTarget; send({ op: "category", name: el.cat.value, color: el.color.value }).then((ok) => ok && el.reset()); }}>
        {/* Default value of a database category colour, which a colour input needs as hex. */}
        <input name="color" type="color" className="h-7 w-9 shrink-0" defaultValue="#5b7db1" aria-label="Category colour" />
        <input name="cat" className={`${inputClass} flex-1 basis-40`} placeholder="Add a category" aria-label="New category name" />
        <Button type="submit" size="sm">Add category</Button>
      </form>
    </Disclosure>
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
  const figures: [string, string][] = [
    ["Tracked", fmtDuration(tracked)],
    ["Planned", fmtDuration(tasks.reduce((n, t) => n + (t.status === "ROLLED_OVER" ? 0 : t.estimateMin ?? 0), 0) * 60)],
    ["Done", `${tasks.filter((t) => t.status === "DONE").length}/${tasks.length}`],
    ["Check-ins", `${logs} of ${Math.floor(tracked / 1800)} expected`],
    ["Longest gap, 09:00 to 18:00", fmtDuration(gap / 1000)],
    ["Top category", top?.sec ? top.name : "none"],
    ["Wasted", fmtDuration(waste)],
  ];
  return (
    <Disclosure title={review ? <span className="inline-flex items-center gap-1.5">Day closed<Check aria-hidden className="h-4 w-4 text-ok" /></span> : "Wrap up the day"}>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {figures.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="tabular text-sm font-medium">{v}</dd></div>)}
      </dl>
      {over.map((t) => <p key={t.id} className="text-sm text-danger">{t.title}: took {fmtDuration(taskActualSec(segs, t.id, now))} vs {fmtDuration(t.estimateMin! * 60)} planned</p>)}
      <p className="text-xs text-muted">For each unfinished task, open More, pick why it slipped, then Tomorrow, Drop or leave it.</p>
      <textarea className={`${inputClass} !h-auto w-full py-2`} rows={3} aria-label="Reflection" placeholder="What would you do differently tomorrow? (optional)" defaultValue={review?.reflection ?? ""} onChange={(e) => setText(e.target.value)} />
      <div className="flex gap-2">
        <Button onClick={() => send({ op: "close", memberId, reflection: text || review?.reflection })}>Close day</Button>
        {review && <Button variant="ghost" onClick={() => send({ op: "reopen", memberId, dayKey: data.today })}>Re-open</Button>}
      </div>
    </Disclosure>
  );
}
