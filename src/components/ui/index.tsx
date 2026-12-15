import React from "react";
import Link from "next/link";

export const money = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;

type Tone = "neutral" | "accent" | "ok" | "warn" | "danger";
type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANT: Record<Variant, string> = {
  primary: "bg-accent text-white hover:bg-accent-hover",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-subtle",
  ghost: "text-muted hover:bg-subtle hover:text-ink",
  danger: "border border-line-strong bg-surface text-danger hover:bg-danger-soft",
};

export function buttonClass(variant: Variant = "secondary", size: "sm" | "md" = "md") {
  // Taller on phones: a fingertip needs about 40px, a mouse pointer does not.
  const s = size === "sm" ? "h-7 px-2.5 text-xs max-md:h-9 max-md:px-3" : "h-9 px-3.5 text-sm max-md:h-10";
  return `inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-45 ${s} ${VARIANT[variant]}`;
}

export function Button({
  variant,
  size,
  className = "",
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...props} />;
}

/** Add a width class at the call site. */
export const inputClass =
  "h-9 min-w-0 rounded-md border border-line-strong max-md:h-10 bg-surface px-3 text-sm text-ink focus:border-accent focus:outline-none";

export function PageHeader({ title, meta, actions }: { title: string; meta?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold">{title}</h1>
        {meta && <div className="mt-0.5 text-sm text-muted">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 max-sm:w-full">{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  actions,
  children,
  flush = false,
  className = "",
}: {
  title?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  /** No body padding, for tables and lists. */
  flush?: boolean;
  className?: string;
}) {
  return (
    <section className={`min-w-0 rounded-lg border border-line bg-surface ${className}`}>
      {(title || actions) && (
        <header className="flex min-h-[48px] flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 sm:px-5">
          <h2 className="text-base font-semibold">{title}</h2>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={flush ? "" : "p-4 sm:p-5"}>{children}</div>
    </section>
  );
}

export interface Stat {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  href?: string;
}

/** Key figures in one ruled strip instead of a grid of floating cards. */
export function StatStrip({ items }: { items: Stat[] }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-flow-col lg:auto-cols-fr">
      {items.map((s) => {
        const body = (
          <>
            <div className="text-xs font-medium text-muted">{s.label}</div>
            <div className="tabular mt-1 text-xl font-semibold sm:mt-1.5 sm:text-3xl">{s.value}</div>
            {s.hint && <div className="mt-0.5 text-xs text-faint">{s.hint}</div>}
          </>
        );
        return s.href ? (
          <Link key={s.label} href={s.href} className="block bg-surface p-3.5 transition-colors hover:bg-subtle sm:p-5">
            {body}
          </Link>
        ) : (
          <div key={s.label} className="bg-surface p-3.5 sm:p-5">
            {body}
          </div>
        );
      })}
    </div>
  );
}

const DOT: Record<Tone, string> = {
  neutral: "bg-line-strong",
  accent: "bg-accent",
  ok: "bg-ok",
  warn: "bg-warn-bar",
  danger: "bg-danger",
};

/** Status as a dot plus text, never a filled pill. */
export function Status({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-muted">
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${DOT[tone]}`} />
      {children}
    </span>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar inline-flex max-w-full gap-0.5 overflow-x-auto rounded-md border border-line bg-subtle p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-7 shrink-0 whitespace-nowrap rounded px-3 text-xs font-medium max-md:h-9 ${value === o.value ? "border border-line-strong bg-surface text-ink" : "border border-transparent text-muted hover:text-ink"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Progress({ pct, tone = "accent" }: { pct: number; tone?: Tone }) {
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-subtle">
      <div className={`h-full ${DOT[tone]}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="px-6 py-10 text-center">
      <p className="text-sm font-medium text-ink">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{body}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function Toast({ message, tone = "neutral" }: { message: string | null; tone?: "neutral" | "danger" }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className={`fixed bottom-5 right-5 z-[60] rounded-md px-4 py-2.5 text-sm font-medium text-white shadow-pop max-md:inset-x-4 max-md:bottom-[calc(4.75rem+env(safe-area-inset-bottom))] max-md:right-4 max-md:text-center ${tone === "danger" ? "bg-danger" : "bg-ink"}`}
    >
      {message}
    </div>
  );
}
