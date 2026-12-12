"use client";
import React, { useState } from "react";
import type { Data } from "@/components/useWork";
import { SLIP_REASONS } from "@/lib/work-types";
import { addDays, dayStartMs, estimateVerdict, fmtDuration, taskActualSec, trackedSec } from "@/lib/work-utils";

const chip = "px-3 py-1.5 rounded-lg text-xs border border-line";
function Card({ title, hint, empty, children }: { title: string; hint: string; empty: boolean; children: React.ReactNode }) {
  return (
    <section className="bento-card p-4 text-xs space-y-2 min-w-0">
      <h2 className="text-sm font-semibold">{title}</h2>
      <p className="text-muted">{hint}</p>
      {empty ? <p>No data in this range yet.</p> : children}
    </section>
  );
}
function Bar({ label, value, max, color, text }: { label: string; value: number; max: number; color: string; text: string }) {
  return (
    <div>
      <div className="flex justify-between gap-2"><span className="truncate">{label}</span><span className="font-mono-num">{text}</span></div>
      <div className="h-2 rounded" style={{ width: `${(100 * value) / (max || 1)}%`, background: color }} />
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
  const cats = [...data.categories, { id: null, name: "Uncategorised", color: "#999999", isWaste: false }]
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
  let angle = 0;
  const donut = timed.map((c) => `${c.color} ${angle}% ${(angle += (100 * c.sec) / total)}%`).join(",");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[1, 7, 30].map((n) => <button key={n} className={`${chip} ${days === n ? "bg-accent text-white" : ""}`} onClick={() => setDays(n)}>{n === 1 ? "Today" : `${n} days`}</button>)}
        <select className={chip} aria-label="Person" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">Both</option>{data.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
        {[["Tracked", fmtDuration(total)], ["Planned", fmtDuration(counted.reduce((n, t) => n + (t.estimateMin ?? 0), 0) * 60)],
          ["Done rate", counted.length ? `${Math.round((100 * done.length) / counted.length)}%` : "–"], ["Actual ÷ estimate", mid ? `${mid.toFixed(1)}×` : "–"],
          ["Check-ins", expected ? `${Math.min(100, Math.round((100 * logs.length) / expected))}%` : "–"], ["Wasted", fmtDuration(cats.filter((c) => c.isWaste).reduce((n, c) => n + c.sec, 0))]]
          .map(([k, v]) => <div key={k} className="bento-card p-3"><div className="text-xs text-muted">{k}</div><div className="font-mono-num text-lg">{v}</div></div>)}
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <Card title="Planned vs actual" hint="Which tasks blow past their estimate." empty={!pairs.length}>
          {pairs.map((p) => (
            <div key={p.t.id}>
              <Bar label={p.t.title} value={p.est} max={max} color="#999999" text={`plan ${fmtDuration(p.est)}`} />
              <Bar label="" value={p.act} max={max} color={estimateVerdict(p.t.estimateMin, p.act) === "OVER" ? "#B4412F" : "#2F6F6B"} text={`actual ${fmtDuration(p.act)}`} />
            </div>
          ))}
        </Card>
        <Card title="Time by category" hint="Where the hours went." empty={!total}>
          <div className="w-32 h-32 rounded-full mx-auto" style={{ background: `conic-gradient(${donut})`, mask: "radial-gradient(transparent 55%, #000 56%)" }} />
          {timed.map((c) => <Bar key={c.name} label={c.name} value={c.sec} max={total} color={c.color} text={`${fmtDuration(c.sec)}, ${Math.round((100 * c.sec) / total)}%`} />)}
        </Card>
        <Card title="Tasks done by category" hint="What actually got finished." empty={!done.length}>
          {cats.filter((c) => c.done).map((c) => <Bar key={c.name} label={c.name} value={c.done} max={done.length} color={c.color} text={String(c.done)} />)}
        </Card>
        <Card title="Why tasks slip" hint="Where it went wrong, per person." empty={!tasks.some((t) => t.slipReason)}>
          {members.flatMap((m) => SLIP_REASONS.map((r) => {
            const n = tasks.filter((t) => t.memberId === m.id && t.slipReason === r.id).length;
            return n ? <Bar key={m.id + r.id} label={`${m.name}: ${r.label}`} value={n} max={tasks.length} color={m.color} text={String(n)} /> : null;
          }))}
        </Card>
        <Card title="Antonio vs Arhan" hint="Tracked hours per day. Dashed line is the 7-day average." empty={!total}>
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
            return <p key={m.id} style={{ color: m.color }}>{m.name}: {v.reduce((a, b) => a + b, 0).toFixed(1)}h, {t.length ? Math.round((100 * t.filter((x) => x.status === "DONE").length) / t.length) : 0}% done</p>;
          })}
        </Card>
        <Card title="Day timeline" hint="06:00 to midnight. Stripes are untracked, dots are check-ins (hover to read)." empty={!total}>
          <div className="max-h-72 overflow-y-auto space-y-2">
            {[...keys].reverse().flatMap((k) => members.map((m) => {
              const pos = (t: number) => Math.max(0, Math.min(100, ((t - dayStartMs(k) - 6 * 3600e3) / (18 * 3600e3)) * 100));
              return (
                <div key={k + m.id}>
                  <span>{k.slice(5)} {m.name}</span>
                  <div className="hatch relative h-5 rounded">
                    {segs.filter((s) => s.memberId === m.id && s.dayKey === k).map((s) => {
                      const a = pos(Date.parse(s.startedAt)), c = data.categories.find((x) => x.id === s.categoryId);
                      return <div key={s.id} title={c?.name ?? "Uncategorised"} className="absolute h-full" style={{ left: `${a}%`, width: `${pos(s.endedAt ? Date.parse(s.endedAt) : now) - a}%`, background: c?.color ?? "#999999" }} />;
                    })}
                    {logs.filter((l) => l.memberId === m.id && l.dayKey === k).map((l) => <span key={l.id} title={l.text} className="absolute top-1.5 w-2 h-2 rounded-full bg-ink" style={{ left: `${pos(Date.parse(l.windowEnd))}%` }} />)}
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
