"use client";
import React, { useState } from "react";
import type { Data } from "@/components/useWork";
import { Panel, Segmented, StatStrip, inputClass } from "@/components/ui";
import { SLIP_REASONS } from "@/lib/work-types";
import { addDays, dayStartMs, estimateVerdict, fmtDuration, taskActualSec, trackedSec } from "@/lib/work-utils";

function Card({ title, legend, empty, children }: { title: string; legend?: string; empty: boolean; children: React.ReactNode }) {
  return (
    <Panel title={title}>
      {empty ? <p className="text-sm text-muted">No data in this range yet.</p> : (
        <div className="space-y-3">
          {children}
          {legend && <p className="text-xs text-faint">{legend}</p>}
        </div>
      )}
    </Panel>
  );
}
/** `color` is a database colour; otherwise `fill` picks a token class. */
function Bar({ label, value, max, color, fill = "bg-line-strong", text }: { label: string; value: number; max: number; color?: string; fill?: string; text: string }) {
  return (
    <div>
      <div className="flex justify-between gap-2 text-xs"><span className="truncate">{label}</span><span className="tabular whitespace-nowrap text-muted">{text}</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-subtle">
        <div className={`h-full ${fill}`} style={{ width: `${(100 * value) / (max || 1)}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

export function Insights({ data, now }: { data: Data; now: number }) {
  const [days, setDays] = useState(7);
  const [who, setWho] = useState("");
  const keys = Array.from({ length: days }, (_, i) => addDays(data.today, i - days + 1));
  const members = data.members.filter((m) => !who || m.id === who);
  const ids = new Set(members.map((m) => m.id));
  const tasks = data.tasks.filter((t) => ids.has(t.memberId) && t.dayKey >= keys[0]);
  const segs = data.segments.filter((s) => ids.has(s.memberId) && s.dayKey >= keys[0]);
  const logs = data.checkIns.filter((c) => ids.has(c.memberId) && c.dayKey >= keys[0]);
  const sum = (list: typeof segs) => trackedSec(list, 0, now, now);
  const total = sum(segs);
  const cats = [...data.categories, { id: null, name: "Uncategorised", color: undefined, isWaste: false }]
    .map((c) => ({ ...c, sec: sum(segs.filter((s) => s.categoryId === c.id)), done: tasks.filter((t) => t.status === "DONE" && t.categoryId === c.id).length }));
  const timed = cats.filter((c) => c.sec > 0);
  const done = tasks.filter((t) => t.status === "DONE");
  const counted = tasks.filter((t) => t.status !== "DROPPED" && t.status !== "ROLLED_OVER");
  const ratios = done.filter((t) => t.estimateMin).map((t) => taskActualSec(data.segments, t.id, now) / (t.estimateMin! * 60)).sort((a, b) => a - b);
  const mid = ratios.length ? (ratios[Math.floor((ratios.length - 1) / 2)] + ratios[Math.ceil((ratios.length - 1) / 2)]) / 2 : 0;
  const expected = Math.floor(total / 1800);
  const pairs = tasks.filter((t) => t.estimateMin).map((t) => ({ t, est: t.estimateMin! * 60, act: taskActualSec(segs, t.id, now) }))
    .filter((p) => p.act).sort((a, b) => Math.abs(b.act - b.est) - Math.abs(a.act - a.est)).slice(0, 12);
  const max = Math.max(1, ...pairs.flatMap((p) => [p.est, p.act]));
  const daily = members.map((m) => ({ m, v: keys.map((k) => sum(segs.filter((s) => s.memberId === m.id && s.dayKey === k)) / 3600) }));
  const top = Math.max(1, ...daily.flatMap((d) => d.v));
  const line = (v: number[]) => v.map((x, i) => `${(i * 300) / Math.max(1, v.length - 1)},${80 - (x / top) * 75}`).join(" ");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Range" value={String(days)} onChange={(v) => setDays(Number(v))}
          options={[{ value: "1", label: "Today" }, { value: "7", label: "7 days" }, { value: "30", label: "30 days" }]} />
        <select className={inputClass} aria-label="Person" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">Both</option>{data.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <StatStrip items={[
        { label: "Tracked", value: fmtDuration(total) },
        { label: "Planned", value: fmtDuration(counted.reduce((n, t) => n + (t.estimateMin ?? 0), 0) * 60) },
        { label: "Done rate", value: counted.length ? `${Math.round((100 * done.length) / counted.length)}%` : "–" },
        { label: "Actual ÷ estimate", value: mid ? `${mid.toFixed(1)}×` : "–" },
        { label: "Check-ins", value: expected ? `${Math.min(100, Math.round((100 * logs.length) / expected))}%` : "–" },
        { label: "Wasted", value: fmtDuration(cats.filter((c) => c.isWaste).reduce((n, c) => n + c.sec, 0)) },
      ]} />
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Card title="Planned vs actual" empty={!pairs.length}>
          {pairs.map((p) => (
            <div key={p.t.id} className="space-y-1">
              <Bar label={p.t.title} value={p.est} max={max} text={`plan ${fmtDuration(p.est)}`} />
              <Bar label="" value={p.act} max={max} fill={estimateVerdict(p.t.estimateMin, p.act) === "OVER" ? "bg-danger" : "bg-accent"} text={`actual ${fmtDuration(p.act)}`} />
            </div>
          ))}
        </Card>
        <Card title="Time by category" empty={!total}>
          {[...timed].sort((a, b) => b.sec - a.sec).map((c) => <Bar key={c.name} label={c.name} value={c.sec} max={total} color={c.color} text={`${fmtDuration(c.sec)}, ${Math.round((100 * c.sec) / total)}%`} />)}
        </Card>
        <Card title="Tasks done by category" empty={!done.length}>
          {cats.filter((c) => c.done).map((c) => <Bar key={c.name} label={c.name} value={c.done} max={done.length} color={c.color} text={String(c.done)} />)}
        </Card>
        <Card title="Why tasks slip" empty={!tasks.some((t) => t.slipReason)}>
          {members.flatMap((m) => SLIP_REASONS.map((r) => {
            const n = tasks.filter((t) => t.memberId === m.id && t.slipReason === r.id).length;
            return n ? <Bar key={m.id + r.id} label={`${m.name}: ${r.label}`} value={n} max={tasks.length} color={m.color} text={String(n)} /> : null;
          }))}
        </Card>
        <Card title="Tracked hours per day" legend="Dashed line is the 7-day average." empty={!total}>
          <svg viewBox="0 0 300 82" className="w-full" role="img" aria-label="Tracked hours per day">
            {daily.map(({ m, v }) => (
              <g key={m.id} stroke={m.color} fill="none" strokeWidth="2">
                <polyline points={line(v)} />
                <polyline strokeDasharray="4" points={line(v.map((_, i) => { const w = v.slice(Math.max(0, i - 6), i + 1); return w.reduce((a, b) => a + b, 0) / w.length; }))} />
                {v.map((x, i) => <circle key={i} r="2" cx={(i * 300) / Math.max(1, v.length - 1)} cy={80 - (x / top) * 75}><title>{`${m.name} ${keys[i]}: ${x.toFixed(1)}h`}</title></circle>)}
              </g>
            ))}
          </svg>
          {daily.map(({ m, v }) => {
            const t = counted.filter((x) => x.memberId === m.id);
            return (
              <p key={m.id} className="tabular flex items-center gap-1.5 text-xs">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: m.color }} />
                {m.name}: {v.reduce((a, b) => a + b, 0).toFixed(1)}h, {t.length ? Math.round((100 * t.filter((x) => x.status === "DONE").length) / t.length) : 0}% done
              </p>
            );
          })}
        </Card>
        <Card title="Day timeline" legend="06:00 to midnight. Stripes are untracked, dots are check-ins (hover to read)." empty={!total}>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {[...keys].reverse().flatMap((k) => members.map((m) => {
              const pos = (t: number) => Math.max(0, Math.min(100, ((t - dayStartMs(k) - 6 * 3600e3) / (18 * 3600e3)) * 100));
              return (
                <div key={k + m.id}>
                  <span className="tabular text-xs text-muted">{k.slice(5)} {m.name}</span>
                  <div className="hatch relative h-5 rounded">
                    {segs.filter((s) => s.memberId === m.id && s.dayKey === k).map((s) => {
                      const a = pos(Date.parse(s.startedAt)), c = data.categories.find((x) => x.id === s.categoryId);
                      return <div key={s.id} title={c?.name ?? "Uncategorised"} className="absolute h-full bg-line-strong" style={{ left: `${a}%`, width: `${pos(s.endedAt ? Date.parse(s.endedAt) : now) - a}%`, backgroundColor: c?.color }} />;
                    })}
                    {logs.filter((l) => l.memberId === m.id && l.dayKey === k).map((l) => <span key={l.id} title={l.text} className="absolute top-1.5 h-2 w-2 rounded-full bg-ink" style={{ left: `${pos(Date.parse(l.windowEnd))}%` }} />)}
                  </div>
                </div>
              );
            }))}
          </div>
        </Card>
      </div>
    </div>
  );
}
