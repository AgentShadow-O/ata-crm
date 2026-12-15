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
  calls: {
    total: number; today: number; previous: number; spoke: number; answered: number; booked: number;
    previousBooked: number; previousAnswered: number; previousSpoke: number;
  };
  breakdown: Record<"phone" | "hour" | "weekday" | "city", Tally[]>;
  coverage: { leads: number; called: number; remaining: number; activeDays: number; perActiveDay: number; daysLeft: number | null };
  funnel: { leads: number; called: number; spoke: number; booked: number; won: number };
  byCity: { city: string; leads: number; called: number; booked: number; won: number; mrr: number }[];
  months: { month: string; mrr: number; clients: number }[];
  avgDaysToWin: number | null;
}

interface Tally { key: string; label: string; calls: number; answered: number; spoke: number; booked: number }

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

const rate = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : null);
/** Percentage-point change against the previous period, or nothing if either side has no calls. */
function points(now: number | null, before: number | null, unit: string): string | undefined {
  if (now === null || before === null) return undefined;
  const d = now - before;
  return d === 0 ? `same as previous ${unit}` : `${d > 0 ? "+" : ""}${d} pts vs previous ${unit}`;
}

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

      <div className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wide text-muted">Reaching people</h3>
        <StatStrip
          items={[
            { label: "Calls", value: calls.total.toLocaleString("en-GB"), hint: change(calls.total, calls.previous, unit) ?? `Last ${unit}` },
            {
              label: "Pickup rate",
              value: pct(calls.answered, calls.total),
              hint: [`${calls.answered} of ${calls.total} answered`, points(rate(calls.answered, calls.total), rate(calls.previousAnswered, calls.previous), unit)].filter(Boolean).join(" · "),
            },
            {
              label: "Reached the owner",
              value: pct(calls.spoke, calls.total),
              hint: [`${calls.spoke} conversations`, points(rate(calls.spoke, calls.total), rate(calls.previousSpoke, calls.previous), unit)].filter(Boolean).join(" · "),
            },
            {
              label: "Stopped at reception",
              value: pct(outcomeTotals.GATEKEEPER, calls.answered),
              hint: `${outcomeTotals.GATEKEEPER} of ${calls.answered} answered calls`,
            },
          ]}
        />
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wide text-muted">Turning calls into clients</h3>
        <StatStrip
          items={[
            {
              label: "Booking rate",
              value: pct(calls.booked, calls.total),
              hint: calls.booked > 0 ? `1 booking per ${Math.round(calls.total / calls.booked)} calls` : "No bookings yet",
            },
            { label: "Talk to booking", value: pct(calls.booked, calls.spoke), hint: `${calls.booked} of ${calls.spoke} conversations` },
            { label: "Not interested", value: pct(outcomeTotals.LOST, calls.spoke), hint: `${outcomeTotals.LOST} of ${calls.spoke} conversations` },
            { label: "Booked to won", value: pct(funnel.won, funnel.booked), hint: `${funnel.won} of ${funnel.booked} booked, all time` },
          ]}
        />
        {calls.total > 0 && calls.total < 50 && (
          <p className="text-xs text-muted">
            Only {calls.total} {calls.total === 1 ? "call" : "calls"} so far, so these rates will jump around. They settle after about 50 calls.
          </p>
        )}
        <details className="text-xs text-muted">
          <summary className="cursor-pointer select-none py-1 hover:text-ink">How these are worked out</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li><b className="font-medium text-ink">Pickup rate:</b> calls where a person answered (anything except No answer) divided by all calls. Voicemail counts as No answer.</li>
            <li><b className="font-medium text-ink">Reached the owner:</b> calls that ended in a real conversation (Callback, Booked or Not interested) divided by all calls.</li>
            <li><b className="font-medium text-ink">Stopped at reception:</b> Gatekeeper calls divided by answered calls.</li>
            <li><b className="font-medium text-ink">Booking rate:</b> bookings divided by all calls. <b className="font-medium text-ink">Talk to booking:</b> bookings divided by conversations.</li>
            <li><b className="font-medium text-ink">Booked to won:</b> deals won divided by deals that reached Call booked or later, across all time.</li>
          </ul>
        </details>
      </div>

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
          {data.coverage.remaining > 0 && (
            <p className="tabular mt-4 border-t border-line pt-3 text-xs text-muted">
              <span className="font-medium text-ink">{data.coverage.remaining.toLocaleString("en-GB")}</span> leads not called yet
              {data.coverage.daysLeft !== null && ` · about ${data.coverage.daysLeft} calling ${data.coverage.daysLeft === 1 ? "day" : "days"} left at ${Math.round(data.coverage.perActiveDay)} calls a day`}
            </p>
          )}
        </Panel>
      </div>

      <WhatsWorking data={data} />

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

const DIMENSIONS = [
  { value: "phone", label: "Phone type" },
  { value: "hour", label: "Time of day" },
  { value: "weekday", label: "Day of week" },
  { value: "city", label: "City" },
] as const;
type Dimension = (typeof DIMENSIONS)[number]["value"];
const MIN_CALLS = 10; // below this a rate is mostly luck

/** Pickup rate for each group of calls, so you can see which numbers, hours and places are worth the effort. */
function WhatsWorking({ data }: { data: Analytics }) {
  const [dim, setDim] = useState<Dimension>("phone");
  const rows = data.breakdown[dim];
  const enough = rows.filter((r) => r.calls >= MIN_CALLS).map((r) => ({ ...r, rate: r.answered / r.calls }));
  const best = enough.length >= 2 ? enough.reduce((a, b) => (b.rate > a.rate ? b : a)) : null;
  const worst = enough.length >= 2 ? enough.reduce((a, b) => (b.rate < a.rate ? b : a)) : null;
  const clear = best && worst && best.rate - worst.rate >= 0.1;
  const insight = clear
    ? `${best.label} picks up the most (${Math.round(best.rate * 100)}% of ${best.calls} calls). ${worst.label} picks up the least (${Math.round(worst.rate * 100)}% of ${worst.calls} calls).`
    : enough.length >= 2
      ? "No clear difference between these yet."
      : `Each group needs about ${MIN_CALLS} calls before it can be compared. Keep calling and this fills in.`;
  const ukNote = dim === "hour" || dim === "weekday";

  return (
    <Panel
      title="What's working"
      actions={<Segmented label="Group calls by" value={dim} options={DIMENSIONS.map((d) => ({ value: d.value, label: d.label }))} onChange={setDim} />}
    >
      {rows.length === 0 ? (
        <EmptyState title="No calls in this period" body="Log some calls and this shows which phone types, hours and cities get answered." />
      ) : (
        <div className="space-y-3">
          <p className="text-sm">
            {insight}
            {ukNote && <span className="text-muted"> Times are UK time, when the business is open.</span>}
          </p>
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="tabular w-full text-left text-sm max-sm:[&_td]:px-1.5 max-sm:[&_th]:px-1.5">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th className="py-2 pr-3 font-medium">{DIMENSIONS.find((d) => d.value === dim)!.label}</th>
                  <th className="px-3 py-2 text-right font-medium">Calls</th>
                  <th className="px-3 py-2 font-medium">Pickup rate</th>
                  <th className="px-3 py-2 text-right font-medium"><span className="sm:hidden">Owner</span><span className="max-sm:hidden">Owner reached</span></th>
                  <th className="py-2 pl-3 text-right font-medium">Booked</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => {
                  const few = r.calls < MIN_CALLS;
                  return (
                    <tr key={r.key} className={few ? "text-muted" : ""}>
                      <td className="whitespace-nowrap py-2.5 pr-3 font-medium">
                        {r.label}
                        {few && <span className="ml-2 text-xs font-normal text-faint max-sm:block">few calls</span>}
                      </td>
                      <td className="px-3 text-right">{r.calls}</td>
                      <td className="px-3 sm:w-52">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-r-[3px] bg-subtle max-sm:min-w-8">
                            <div className={`h-full ${few ? "bg-line-strong" : "bg-accent"}`} style={{ width: `${(r.answered / r.calls) * 100}%`, minWidth: r.answered ? 2 : 0 }} />
                          </div>
                          <span className="w-10 text-right text-xs">{pct(r.answered, r.calls)}</span>
                        </div>
                      </td>
                      <td className="px-3 text-right">{pct(r.spoke, r.calls)}</td>
                      <td className="py-2.5 pl-3 text-right">{r.booked}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Panel>
  );
}
