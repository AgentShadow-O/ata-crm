"use client";

import React, { useState } from "react";

/**
 * Small, dependency-free charts. Marks follow the app's quiet style: columns capped at
 * 24px with a 4px rounded top, a 2px gap between stacked segments, hairline recessive
 * axes, and a legend plus hover read-out so colour is never the only way to read them.
 * The categorical hues are the validated reference set (slots 1 to 5, in fixed order).
 */
export const SERIES_COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"];

export interface ColumnItem {
  /** Axis label (shown for the first, middle and last column). */
  label: string;
  /** Full label for the hover read-out. */
  title: string;
  parts: number[];
}

export interface Series {
  key: string;
  label: string;
  color: string;
}

export function Legend({ series, totals }: { series: Series[]; totals?: number[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {series.map((s, i) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span aria-hidden className="h-2 w-2 rounded-sm" style={{ backgroundColor: s.color }} />
          {s.label}
          {totals && <span className="tabular text-ink">{totals[i].toLocaleString("en-GB")}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Stacked (or single-series) column chart on one baseline, with an optional dashed target line. */
export function ColumnChart({
  items,
  series,
  target,
  targetLabel,
  height = 160,
  format = (n: number) => n.toLocaleString("en-GB"),
  empty,
}: {
  items: ColumnItem[];
  series: Series[];
  target?: number;
  targetLabel?: string;
  height?: number;
  format?: (n: number) => string;
  empty?: React.ReactNode;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = items.map((i) => i.parts.reduce((a, b) => a + b, 0));
  const most = Math.max(0, ...totals);
  // A target far above what has been logged would flatten every column, so it only draws once
  // the data gets within reach of it (the daily-progress meter already shows the target).
  const showTarget = target !== undefined && target > 0 && most >= target * 0.3;
  const peak = Math.max(1, most, showTarget ? target! : 0);
  const none = most === 0;
  const active = hover === null ? null : items[hover];

  return (
    <div>
      <div className="tabular mb-2 min-h-[20px] text-xs text-muted" aria-live="polite">
        {active ? (
          <>
            <span className="font-medium text-ink">{active.title}</span>
            {" · "}
            {format(totals[hover!])}
            {series.length > 1 &&
              series
                .map((s, i) => (active.parts[i] ? ` · ${active.parts[i]} ${s.label.toLowerCase()}` : ""))
                .join("")}
          </>
        ) : none ? null : (
          "Hover a column for the detail"
        )}
      </div>
      <div className="relative" style={{ height }}>
        {/* hairline baseline and mid gridline */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 border-t border-line" />
        <div aria-hidden className="absolute inset-x-0 top-1/2 border-t border-line/60" />
        {!none && (
          <span aria-hidden className="tabular absolute -top-0.5 left-0 bg-surface pr-1 text-[11px] leading-none text-faint">
            {format(peak)}
          </span>
        )}
        {showTarget && (
          <div
            aria-hidden
            className="absolute inset-x-0 z-10 border-t-[1.5px] border-dashed border-muted"
            style={{ bottom: `${(target / peak) * 100}%` }}
          >
            <span className="tabular absolute right-0 -top-4 bg-surface pl-1 text-[11px] leading-none text-muted">
              {targetLabel ?? "Target"} {format(target!)}
            </span>
          </div>
        )}
        <div className="absolute inset-0 flex items-end gap-[3px]" role="img" aria-label="Column chart; the table view below has the same numbers">
          {items.map((item, i) => (
            <div
              key={i}
              className="flex h-full min-w-0 flex-1 items-end justify-center"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <div
                className={`flex w-full max-w-[24px] flex-col-reverse gap-[2px] ${hover === i ? "opacity-100" : hover === null ? "opacity-100" : "opacity-60"}`}
                style={{ height: `${(totals[i] / peak) * 100}%` }}
              >
                {series.map((s, si) => {
                  const v = item.parts[si];
                  if (!v) return null;
                  const topMost = item.parts.slice(si + 1).every((p) => !p);
                  return (
                    <div
                      key={s.key}
                      className={topMost ? "rounded-t-[4px]" : ""}
                      style={{ flexGrow: v, flexBasis: 0, minHeight: 2, backgroundColor: s.color }}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden className="tabular mt-1.5 flex justify-between whitespace-nowrap text-[11px] text-faint">
        <span>{items[0]?.label}</span>
        {items.length > 2 && <span>{items[Math.floor((items.length - 1) / 2)].label}</span>}
        {items.length > 1 && <span>{items[items.length - 1].label}</span>}
      </div>
      {none && empty && <div className="pt-3">{empty}</div>}
    </div>
  );
}

/** Ranked horizontal bars, one hue: a name, a bar and a figure per row on one baseline. */
export function BarRows({
  rows,
  max,
  color = "var(--accent)",
}: {
  rows: { label: string; value: number; figure?: React.ReactNode; note?: React.ReactNode }[];
  max?: number;
  color?: string;
}) {
  const peak = Math.max(1, max ?? 0, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="tabular shrink-0">
              <span className="font-medium">{r.figure ?? r.value.toLocaleString("en-GB")}</span>
              {r.note && <span className="ml-2 text-xs text-muted">{r.note}</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-r-[4px] bg-subtle">
            <div className="h-full rounded-r-[4px]" style={{ width: `${(r.value / peak) * 100}%`, backgroundColor: color, minWidth: r.value > 0 ? 3 : 0 }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** The same numbers as a table, for screen readers and anyone who wants exact figures. */
export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="group mt-3 text-xs">
      <summary className="cursor-pointer list-none text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
        <span className="underline decoration-dotted">View as table</span>
      </summary>
      <div className="mt-2 max-h-56 overflow-auto rounded-md border border-line">
        <table className="tabular w-full text-left">
          <thead className="sticky top-0 bg-subtle text-muted">
            <tr>
              {head.map((h) => (
                <th key={h} className="px-3 py-1.5 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j} className="px-3 py-1">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
