"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useCrm } from "@/components/CrmProvider";
import { BarRows, ColumnChart, DataTable, Legend, SERIES_COLORS, type Series } from "@/components/charts";
import { EmptyState, Panel, Progress, Segmented, StatStrip, money } from "@/components/ui";
import { CALL_OUTCOMES } from "@/lib/leads";

interface Analytics {
  days: number;
  daily: { day: string; NO_ANSWER: number; GATEKEEPER: number; CALLBACK: number; BOOKED: number; LOST: number; total: number }[];
  outcomeTotals: Record<"NO_ANSWER" | "GATEKEEPER" | "CALLBACK" | "BOOKED" | "LOST", number>;
  calls: { total: number; today: number; previous: number; spoke: number; booked: number; previousBooked: number };
  funnel: { leads: number; called: number; spoke: number; booked: number; won: number };
  byCity: { city: string; leads: number; called: number; booked: number; won: number; mrr: number }[];
  months: { month: string; mrr: number; clients: number }[];
  avgDaysToWin: number | null;
}

const PERIODS = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
];

const OUTCOME_KEYS = ["NO_ANSWER", "GATEKEEPER", "CALLBACK", "BOOKED", "LOST"] as const;
// Fixed order, one validated hue per outcome (never re-assigned when a filter changes).
const SERIES: Series[] = OUTCOME_KEYS.map((k, i) => ({
  key: k,
  label: CALL_OUTCOMES.find((o) => o.value === k)!.label,
  color: SERIES_COLORS[i],
}));

const pct = (n: number, of: number) => (of > 0 ? `${Math.round((n / of) * 100)}%` : "-");
const fmtDay = (key: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${key}T12:00:00`).toLocaleDateString("en-GB", opts);
const fmtMonth = (key: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${key}-15T12:00:00`).toLocaleDateString("en-GB", opts);

function change(now: number, before: number, unit: string): string | undefined {
  if (before === 0 && now === 0) return undefined;
  const d = now - before;
  return `${d >= 0 ? "+" : ""}${d} vs previous ${unit}`;
}

export function Performance() {
  const { settings, leadsLoaded } = useCrm();
  const [days, setDays] = useState("30");
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/crm/analytics?days=${days}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      setData(await res.json());
      setError(false);
    } catch {
      setError(true);
    }
  }, [days]);

  useEffect(() => {
    void load();
    const t = setInterval(() => document.visibilityState === "visible" && void load(), 15000);
    return () => clearInterval(t);
  }, [load]);

  if (!leadsLoaded) return null;
  if (!data) {
    return (
      <Panel title="Performance">
        <p role={error ? "alert" : "status"} className={`text-sm ${error ? "text-danger" : "text-muted"}`}>
          {error ? "Could not load the analytics. It retries every few seconds." : "Loading"}
        </p>
      </Panel>
    );
  }

  const { calls, funnel, outcomeTotals } = data;
  const target = settings.dailyCallTarget;
  const unit = `${data.days} days`;
  const noCalls = calls.total === 0;
  const stepRows = [
    { label: "Leads", value: funnel.leads },
    { label: "Called", value: funnel.called },
    { label: "Spoke to the owner", value: funnel.spoke },
    { label: "Call booked", value: funnel.booked },
    { label: "Won", value: funnel.won },
  ].map((r, i, all) => ({
    label: r.label,
    value: r.value,
    figure: r.value.toLocaleString("en-GB"),
    note: i === 0 ? undefined : `${pct(r.value, all[i - 1].value)} of ${all[i - 1].label.toLowerCase()}`,
  }));
  const mrrNow = data.months[data.months.length - 1]?.mrr ?? 0;
  const noClients = data.months.every((m) => m.clients === 0);

  return (
    <section aria-label="Performance" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Performance</h2>
          <p className="tabular text-sm text-muted">
            {calls.today} of {target} calls today
          </p>
          <div className="mt-1.5 w-56">
            <Progress pct={(calls.today / target) * 100} tone={calls.today >= target ? "ok" : "accent"} />
          </div>
        </div>
        <Segmented label="Period" value={days} options={PERIODS} onChange={setDays} />
      </div>

      <StatStrip
        items={[
          { label: "Calls", value: calls.total.toLocaleString("en-GB"), hint: change(calls.total, calls.previous, unit) ?? `Last ${unit}` },
          { label: "Spoke to the owner", value: pct(calls.spoke, calls.total), hint: `${calls.spoke} of ${calls.total} calls` },
          { label: "Calls booked", value: calls.booked, hint: change(calls.booked, calls.previousBooked, unit) ?? `${pct(calls.booked, calls.total)} of calls` },
          {
            label: "Average time to win",
            value: data.avgDaysToWin === null ? "-" : `${Math.round(data.avgDaysToWin)} days`,
            hint: data.avgDaysToWin === null ? "Shows after the first win" : "From lead to won",
          },
        ]}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <Panel title="Calls per day" className="lg:col-span-2">
          <div className="space-y-3">
            <ColumnChart
              items={data.daily.map((d) => ({
                label: fmtDay(d.day, { day: "numeric", month: "short" }),
                title: fmtDay(d.day, { weekday: "short", day: "numeric", month: "short" }),
                parts: OUTCOME_KEYS.map((k) => d[k]),
              }))}
              series={SERIES}
              target={target}
              targetLabel="Daily target"
              empty={
                <EmptyState
                  title="No calls logged yet"
                  body="Each outcome you log from Leads appears here, split by result."
                />
              }
            />
            <Legend series={SERIES} totals={OUTCOME_KEYS.map((k) => outcomeTotals[k])} />
            {!noCalls && (
              <DataTable
                head={["Day", ...SERIES.map((s) => s.label), "Total"]}
                rows={[...data.daily].reverse().map((d) => [
                  fmtDay(d.day, { weekday: "short", day: "numeric", month: "short" }),
                  ...OUTCOME_KEYS.map((k) => d[k]),
                  d.total,
                ])}
              />
            )}
          </div>
        </Panel>

        <Panel title="From lead to client" actions={<span className="text-xs text-muted">All time</span>}>
          <BarRows rows={stepRows} />
        </Panel>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <Panel title="By city" flush className="overflow-hidden lg:col-span-2">
          {data.byCity.length === 0 ? (
            <EmptyState title="No leads yet" body="Sync a city on the Leads tab." />
          ) : (
            <div className="overflow-x-auto">
              <table className="tabular w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-muted">
                    <th className="px-5 py-2.5 font-medium">City</th>
                    <th className="px-3 py-2.5 text-right font-medium">Leads</th>
                    <th className="px-3 py-2.5 font-medium">Called</th>
                    <th className="px-3 py-2.5 text-right font-medium">Booked</th>
                    <th className="px-3 py-2.5 text-right font-medium">Won</th>
                    <th className="px-5 py-2.5 text-right font-medium">MRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.byCity.map((c) => (
                    <tr key={c.city} className="h-11 hover:bg-subtle/60">
                      <td className="px-5">
                        <Link href={`/pipeline`} className="font-medium hover:underline max-md:-my-2.5 max-md:inline-block max-md:py-2.5">
                          {c.city}
                        </Link>
                      </td>
                      <td className="px-3 text-right">{c.leads}</td>
                      <td className="w-44 px-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-r-[3px] bg-subtle">
                            <div className="h-full bg-accent" style={{ width: `${c.leads ? (c.called / c.leads) * 100 : 0}%`, minWidth: c.called ? 2 : 0 }} />
                          </div>
                          <span className="w-20 text-right text-xs text-muted">
                            {c.called} · {pct(c.called, c.leads)}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 text-right">{c.booked}</td>
                      <td className="px-3 text-right">{c.won}</td>
                      <td className="px-5 text-right">{c.mrr ? money(c.mrr) : <span className="text-faint">-</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Active MRR" actions={<span className="tabular text-sm font-medium">{money(mrrNow)}</span>}>
          <ColumnChart
            height={120}
            items={data.months.map((m) => ({
              label: fmtMonth(m.month, { month: "short" }),
              title: `${fmtMonth(m.month, { month: "long", year: "numeric" })} · ${m.clients} ${m.clients === 1 ? "client" : "clients"}`,
              parts: [m.mrr],
            }))}
            series={[{ key: "mrr", label: "MRR", color: "#2F6F6B" }]}
            format={(n) => money(n)}
            empty={noClients ? <EmptyState title="No clients yet" body="Monthly revenue builds here as deals are won." /> : undefined}
          />
        </Panel>
      </div>
    </section>
  );
}
