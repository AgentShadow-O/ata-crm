"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { unlogged, useWork } from "@/components/useWork";
import { fmtClock, isCheckInDue } from "@/lib/work-utils";

export function WorkNudge() {
  const { data, now } = useWork();
  const [me, setMe] = useState("");
  const [snooze, setSnooze] = useState(0);
  useEffect(() => { try { setMe(localStorage.getItem("ata.work.me") ?? ""); } catch {} }, [now]);
  const run = data?.segments.find((s) => s.memberId === me && !s.endedAt);
  const due = !!((now ?? 0) > snooze && data && now && me && isCheckInDue(unlogged(data.segments, data.checkIns, me, now)));
  useEffect(() => { document.title = (due ? "⏰ " : "") + "ATA Consulting CRM"; }, [due]);
  if (!run && !due) return null;
  return (
    <div className="mx-6 mb-3 flex gap-2">
    <Link href="/work" className={`flex-1 px-4 py-2 rounded-xl border text-xs ${due ? "border-warn text-warn" : "border-line text-muted"} bg-surface`}>
      {due ? "⏰ 30 min tracked. What did you do? Log it" : `● ${fmtClock((now! - Date.parse(run!.startedAt)) / 1000)} · ${data!.tasks.find((t) => t.id === run!.taskId)?.title ?? "Timer running"}`}
    </Link>
    {due && <button className="text-xs underline text-muted" onClick={() => setSnooze(now! + 300000)}>Snooze 5 min</button>}
    </div>
  );
}
