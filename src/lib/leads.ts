import type { LeadRecord } from "@/lib/demo-data";

/** Sheet tab names compare case-insensitively, ignoring stray spaces. */
export function sameTab(a?: string | null, b?: string | null): boolean {
  return (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
}

/** The "city" is the sheet tab a lead came from (Bolton, Oldham, ...). */
export const cityOf = (lead: { sheetTab: string }) => lead.sheetTab.trim();

export function citiesOf(leads: { sheetTab: string }[]): string[] {
  return [...new Set(leads.map(cityOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** wa.me link for a UK-style number, or "" when there is no usable number. */
export function whatsappUrl(phone: string): string {
  let digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = `44${digits.slice(1)}`;
  return digits.length >= 8 ? `https://wa.me/${digits}` : "";
}

/** One CSV document from rows of cells (Excel-friendly, quotes escaped). */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const t = String(v ?? "");
    return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** A callback is due when it has no date yet, or its date is today or earlier. */
export function isCallbackDue(lead: LeadRecord, now: Date = new Date()): boolean {
  if (lead.stage !== "ATTEMPTING" && lead.stage !== "CONNECTED") return false;
  if (!lead.nextActionAt) return true;
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  return new Date(lead.nextActionAt).getTime() <= endOfToday.getTime();
}

export type CallOutcome = "NO_ANSWER" | "GATEKEEPER" | "CALLBACK" | "BOOKED" | "LOST";

/**
 * sheetLabel is what goes into the sheet's Status column. The sheet sync reads "call" as a
 * callback and "book" as booked, so keep those words in the labels.
 */
export const CALL_OUTCOMES: { value: CallOutcome; label: string; sheetLabel: string }[] = [
  { value: "NO_ANSWER", label: "No answer", sheetLabel: "No answer - call back" },
  { value: "GATEKEEPER", label: "Gatekeeper", sheetLabel: "Gatekeeper - call back" },
  { value: "CALLBACK", label: "Callback", sheetLabel: "Callback" },
  { value: "BOOKED", label: "Booked", sheetLabel: "Booked" },
  { value: "LOST", label: "Not interested", sheetLabel: "Not interested" },
];

export function stageForOutcome(outcome: CallOutcome): LeadRecord["stage"] {
  if (outcome === "BOOKED") return "CALL_BOOKED";
  if (outcome === "LOST") return "CLOSED_LOST";
  return "ATTEMPTING";
}

/** Stages with nothing left to chase: the next action date is cleared. */
export function endsFollowUp(stage: LeadRecord["stage"]): boolean {
  return stage === "CALL_BOOKED" || stage === "CLOSED_WON" || stage === "CLOSED_LOST";
}

/** Sheet-synced leads carry a placeholder price until a call is booked. */
export function showsMoney(stage: LeadRecord["stage"]): boolean {
  return stage === "CALL_BOOKED" || stage === "PROPOSAL" || stage === "CLOSED_WON";
}

/** Returns "" for blanks and for the stand-in text used when a field is missing. */
export function known(value?: string | null): string {
  const v = (value ?? "").trim();
  return v === "Owner / Director" || v === "Owner" || v === "Not listed" ? "" : v;
}

/** Local calendar date as YYYY-MM-DD, for date inputs. */
export function dateInputValue(daysAhead = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The lead as it looks after a call. callbackDate is YYYY-MM-DD, default tomorrow. */
export function applyOutcome(
  lead: LeadRecord,
  outcome: CallOutcome,
  callbackDate?: string,
  delayDays = 1
): LeadRecord {
  const stage = stageForOutcome(outcome);
  let next: Date | null = null;
  if (!endsFollowUp(stage)) {
    const picked = outcome === "CALLBACK" && callbackDate ? callbackDate : dateInputValue(delayDays);
    const [y, m, d] = picked.split("-").map(Number);
    next = new Date(y, m - 1, d, 9);
  }
  return {
    ...lead,
    stage,
    statusLabel: stage === "CALL_BOOKED" ? "booked" : stage === "CLOSED_LOST" ? "sheet lead" : "callback",
    nextActionAt: next ? next.toISOString() : null,
    nextCallDate: next ? next.toLocaleDateString("en-GB") : "Today",
  };
}

export function leadStatus(lead: LeadRecord): { tone: "neutral" | "ok" | "warn" | "danger"; label: string } {
  switch (lead.stage) {
    case "ATTEMPTING":
    case "CONNECTED":
      if (isCallbackDue(lead)) return { tone: "warn", label: "Callback due" };
      return {
        tone: "neutral",
        label: `Callback ${new Date(lead.nextActionAt!).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`,
      };
    case "CALL_BOOKED":
      return { tone: "ok", label: "Booked" };
    case "PROPOSAL":
      return { tone: "ok", label: "Proposal sent" };
    case "CLOSED_WON":
      return { tone: "ok", label: "Client" };
    case "CLOSED_LOST":
      return { tone: "danger", label: "Lost" };
    default:
      return { tone: "neutral", label: "Not called" };
  }
}
