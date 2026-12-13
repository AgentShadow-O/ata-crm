"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, Timer } from "lucide-react";
import { unlogged, useWork } from "@/components/useWork";
import { Button } from "@/components/ui";
import { fmtClock, isCheckInDue } from "@/lib/work-utils";

export function WorkNudge() {
  const { data, now } = useWork();
  const [me, setMe] = useState("");
  const [snooze, setSnooze] = useState(0);
  useEffect(() => { try { setMe(localStorage.getItem("ata.work.me") ?? ""); } catch {} }, [now]);
  const run = data?.segments.find((s) => s.memberId === me && !s.endedAt);
  const due = !!((now ?? 0) > snooze && data && now && me && isCheckInDue(unlogged(data.segments, data.checkIns, me, now)));
  useEffect(() => { document.title = (due ? "(Log due) " : "") + "ATA Consulting CRM"; }, [due]);
  if (!run && !due) return null;
  const Icon = due ? Bell : Timer;
  return (
    <div className={`border-b ${due ? "border-warn-bar bg-warn-soft text-warn" : "border-line bg-surface text-muted"}`}>
      <div className="mx-auto flex min-h-[36px] w-full max-w-[1320px] items-center gap-3 px-4 text-xs sm:px-8">
        <Link href="/work" className="flex min-w-0 flex-1 items-center gap-2 py-2 font-medium">
          <Icon aria-hidden className="h-3.5 w-3.5 shrink-0" />
          {due ? (
            <span className="truncate">30 min tracked. What did you do? Log it</span>
          ) : (
            <>
              <span className="tabular text-ink">{fmtClock((now! - Date.parse(run!.startedAt)) / 1000)}</span>
              <span className="truncate">{data!.tasks.find((t) => t.id === run!.taskId)?.title ?? "Timer running"}</span>
            </>
          )}
        </Link>
        {due && <Button size="sm" variant="ghost" onClick={() => setSnooze(now! + 300000)}>Snooze 5 min</Button>}
      </div>
    </div>
  );
}
