"use client";
import { useCallback, useEffect, useState } from "react";
import type { CheckInDto, SegmentDto, WorkState, WorkTaskDto } from "@/lib/work-types";
import { dayKeyOf, dayStartMs, unloggedSec } from "@/lib/work-utils";

export type Data = WorkState;

export function useWork() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [now, setNow] = useState<number | null>(null);
  const [skew, setSkew] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/work", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d: Data = await res.json();
      setSkew(Date.parse(d.serverNow) - Date.now());
      setData(d);
      setLoadError("");
    } catch { setLoadError("Could not load Focus. Retrying…"); }
  }, []);

  useEffect(() => {
    refresh();
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => document.visibilityState === "visible" && refresh(), 10000);
    return () => { clearInterval(tick); clearInterval(poll); };
  }, [refresh]);

  const send = async (body: object) => {
    try {
      const res = await fetch("/api/work", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      setError(res.ok ? "" : (await res.json()).error);
      await refresh();
      return res.ok;
    } catch { setError("Could not reach the server."); return false; }
  };
  return { data, error: error || loadError, now: now === null ? null : now + skew, send };
}

export function unlogged(segments: SegmentDto[], checkIns: CheckInDto[], memberId: string, now: number) {
  const start = dayStartMs(dayKeyOf(now));
  const last = checkIns.find((c) => c.memberId === memberId);
  const cursor = Math.max(start, last ? Date.parse(last.windowEnd) : 0);
  return unloggedSec(segments.filter((s) => s.memberId === memberId), cursor, now);
}
export type Task = WorkTaskDto;
