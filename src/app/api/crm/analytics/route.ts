import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { loadActiveSheetId } from "@/lib/settings-server";
import { inActiveSheet } from "@/lib/sheetLayout";
import { addDays, dayKeyOf } from "@/lib/work-utils";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const OUTCOMES = ["NO_ANSWER", "GATEKEEPER", "CALLBACK", "BOOKED", "LOST"] as const;
type Outcome = (typeof OUTCOMES)[number];

// When someone picks up depends on the prospect's clock, not ours: the team is in India, the leads are in the UK.
const LEAD_TZ = "Europe/London";
const hourOf = new Intl.DateTimeFormat("en-GB", { timeZone: LEAD_TZ, hour: "numeric", hourCycle: "h23" });
const weekdayOf = new Intl.DateTimeFormat("en-GB", { timeZone: LEAD_TZ, weekday: "short" });
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PHONE_LABEL: Record<string, string> = { MOBILE_WHATSAPP: "Mobile", LANDLINE: "Landline", FREEPHONE: "Freephone", UNKNOWN: "Other" };

/** 9 becomes "9–10am", 11 becomes "11am–12pm". */
function hourLabel(h: number) {
  const part = (n: number) => ({ n: n % 12 || 12, s: n % 24 < 12 ? "am" : "pm" });
  const a = part(h);
  const b = part(h + 1);
  return a.s === b.s ? `${a.n}–${b.n}${b.s}` : `${a.n}${a.s}–${b.n}${b.s}`;
}

interface Tally { calls: number; answered: number; spoke: number; booked: number }
const blank = (): Tally => ({ calls: 0, answered: 0, spoke: 0, booked: 0 });
function add(t: Tally, outcome: Outcome) {
  t.calls++;
  if (outcome !== "NO_ANSWER") t.answered++; // a person picked up (reception, owner, or anyone else)
  if (outcome === "CALLBACK" || outcome === "BOOKED" || outcome === "LOST") t.spoke++; // a real conversation
  if (outcome === "BOOKED") t.booked++;
}

/** Supabase returns at most 1000 rows per request, so page through. */
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

export async function GET(req: NextRequest) {
  try {
    const days = Math.min(365, Math.max(7, Number(req.nextUrl.searchParams.get("days")) || 30));
    const sb = db();
    const now = Date.now();
    const today = dayKeyOf(now);
    const firstDay = addDays(today, -(days - 1));
    const prevFirstDay = addDays(firstDay, -days);

    const activeSheet = await loadActiveSheetId();
    const [allCalls, companies, deals, clients, contacts] = await Promise.all([
      fetchAll<{ companyId: string; outcome: string | null; occurredAt: string }>((a, b) =>
        sb.from("Activity").select("companyId,outcome,occurredAt").eq("type", "COLD_CALL").order("occurredAt", { ascending: true }).range(a, b)
      ),
      fetchAll<{ id: string; sheetTabName: string | null; sheetSourceId: string | null }>((a, b) =>
        sb.from("Company").select("id,sheetTabName,sheetSourceId").order("createdAt", { ascending: true }).range(a, b)
      ),
      fetchAll<{ companyId: string; stage: string; customMrr: number; createdAt: string; closedAt: string | null }>((a, b) =>
        sb.from("Deal").select("companyId,stage,customMrr,createdAt,closedAt").order("createdAt", { ascending: true }).range(a, b)
      ),
      fetchAll<{ companyId: string; startDate: string; monthlyRetainer: number }>((a, b) =>
        sb.from("ClientProfile").select("companyId,startDate,monthlyRetainer").order("startDate", { ascending: true }).range(a, b)
      ),
      fetchAll<{ id: string; companyId: string; phoneType: string }>((a, b) =>
        sb.from("Contact").select("id,companyId,phoneType").order("id", { ascending: true }).range(a, b)
      ),
    ]);
    const phoneTypeOf = new Map<string, string>();
    for (const c of contacts) if (!phoneTypeOf.has(c.companyId)) phoneTypeOf.set(c.companyId, c.phoneType);

    // The sheet's "list" tab is an index of cities, not businesses. Leads from a sheet that is not
    // the one in use stay in the database but are left out of every number here.
    const real = companies.filter(
      (c) => (c.sheetTabName ?? "").toLowerCase() !== "list" && inActiveSheet(c.sheetSourceId, activeSheet)
    );
    const cityOfCompany = new Map(real.map((c) => [c.id, (c.sheetTabName || "Unknown").trim()]));
    // Calls made to leads from another sheet stay in the database but are not part of these numbers,
    // so a new campaign starts from zero instead of inheriting the last one's pickup rate.
    const calls = allCalls.filter((c) => cityOfCompany.has(c.companyId));

    // ── Calls per day, this period (team timezone) ──
    const perDay = new Map<string, Record<Outcome, number>>();
    for (let i = 0; i < days; i++) {
      perDay.set(addDays(firstDay, i), { NO_ANSWER: 0, GATEKEEPER: 0, CALLBACK: 0, BOOKED: 0, LOST: 0 });
    }
    const outcomeTotals: Record<Outcome, number> = { NO_ANSWER: 0, GATEKEEPER: 0, CALLBACK: 0, BOOKED: 0, LOST: 0 };
    let prevCalls = 0;
    let prevBooked = 0;
    let prevAnswered = 0;
    let prevSpoke = 0;
    const byPhone = new Map<string, Tally>();
    const byHour = new Map<number, Tally>();
    const byWeekday = new Map<string, Tally>();
    const byCallCity = new Map<string, Tally>();
    const tally = <K,>(m: Map<K, Tally>, k: K, outcome: Outcome) => {
      const t = m.get(k) ?? blank();
      add(t, outcome);
      m.set(k, t);
    };
    for (const c of calls) {
      const when = new Date(c.occurredAt);
      const key = dayKeyOf(when);
      const outcome = (c.outcome ?? "") as Outcome;
      if (key >= prevFirstDay && key < firstDay) {
        prevCalls++;
        if (outcome === "BOOKED") prevBooked++;
        if (OUTCOMES.includes(outcome) && outcome !== "NO_ANSWER") prevAnswered++;
        if (outcome === "CALLBACK" || outcome === "BOOKED" || outcome === "LOST") prevSpoke++;
      }
      const bucket = perDay.get(key);
      if (bucket && OUTCOMES.includes(outcome)) {
        bucket[outcome]++;
        outcomeTotals[outcome]++;
        tally(byPhone, PHONE_LABEL[phoneTypeOf.get(c.companyId) ?? "UNKNOWN"] ?? "Other", outcome);
        tally(byHour, Number(hourOf.format(when)), outcome);
        tally(byWeekday, weekdayOf.format(when), outcome);
        tally(byCallCity, cityOfCompany.get(c.companyId) ?? "Unknown", outcome);
      }
    }
    const rowsOf = <K extends string | number>(m: Map<K, Tally>, label: (k: K) => string, order: (a: K, b: K) => number) =>
      [...m.entries()].sort(([a], [b]) => order(a, b)).map(([k, t]) => ({ key: String(k), label: label(k), ...t }));
    const breakdown = {
      phone: rowsOf(byPhone, (k) => k, (a, b) => ["Mobile", "Landline", "Freephone", "Other"].indexOf(a) - ["Mobile", "Landline", "Freephone", "Other"].indexOf(b)),
      hour: rowsOf(byHour, hourLabel, (a, b) => a - b),
      weekday: rowsOf(byWeekday, (d) => d, (a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b)),
      city: rowsOf(byCallCity, (c) => c, (a, b) => (byCallCity.get(b)?.calls ?? 0) - (byCallCity.get(a)?.calls ?? 0)),
    };
    const daily = [...perDay.entries()].map(([day, o]) => ({ day, ...o, total: OUTCOMES.reduce((n, k) => n + o[k], 0) }));
    const callsTotal = daily.reduce((n, d) => n + d.total, 0);
    const callsToday = perDay.get(today) ? OUTCOMES.reduce((n, k) => n + perDay.get(today)![k], 0) : 0;
    const spoke = outcomeTotals.CALLBACK + outcomeTotals.BOOKED + outcomeTotals.LOST;
    const answered = callsTotal - outcomeTotals.NO_ANSWER;

    // ── Funnel and per-city table (all time, current state of every lead) ──
    const calledIds = new Set<string>();
    const spokeIds = new Set<string>();
    const bookedIds = new Set<string>();
    for (const c of calls) {
      calledIds.add(c.companyId);
      if (c.outcome === "CALLBACK" || c.outcome === "BOOKED" || c.outcome === "LOST") spokeIds.add(c.companyId);
      if (c.outcome === "BOOKED") bookedIds.add(c.companyId);
    }
    const wonIds = new Set<string>();
    const dealByCompany = new Map<string, (typeof deals)[number]>();
    for (const d of deals) {
      if (!dealByCompany.has(d.companyId)) dealByCompany.set(d.companyId, d);
      if (d.stage === "CALL_BOOKED" || d.stage === "PROPOSAL" || d.stage === "CLOSED_WON") bookedIds.add(d.companyId);
      if (d.stage === "CLOSED_WON") wonIds.add(d.companyId);
    }
    const inScope = (id: string) => cityOfCompany.has(id);
    const count = (s: Set<string>) => [...s].filter(inScope).length;
    const leads = real.length;
    const funnel = {
      leads,
      called: count(calledIds),
      spoke: count(spokeIds),
      booked: count(bookedIds),
      won: count(wonIds),
    };

    const retainerByCompany = new Map(clients.map((c) => [c.companyId, c.monthlyRetainer]));
    const cityMap = new Map<string, { city: string; leads: number; called: number; booked: number; won: number; mrr: number }>();
    for (const c of real) {
      const city = cityOfCompany.get(c.id)!;
      const row = cityMap.get(city) ?? { city, leads: 0, called: 0, booked: 0, won: 0, mrr: 0 };
      row.leads++;
      if (calledIds.has(c.id)) row.called++;
      if (bookedIds.has(c.id)) row.booked++;
      if (wonIds.has(c.id)) {
        row.won++;
        row.mrr += retainerByCompany.get(c.id) ?? dealByCompany.get(c.id)?.customMrr ?? 0;
      }
      cityMap.set(city, row);
    }
    const byCity = [...cityMap.values()].sort((a, b) => b.leads - a.leads);

    // ── How far through the list, and how long the rest will take at the current pace ──
    const activeDays = daily.filter((d) => d.total > 0).length;
    const perActiveDay = activeDays ? callsTotal / activeDays : 0;
    const remaining = Math.max(0, funnel.leads - funnel.called);
    const coverage = {
      leads: funnel.leads,
      called: funnel.called,
      remaining,
      activeDays,
      perActiveDay,
      daysLeft: perActiveDay > 0 ? Math.ceil(remaining / perActiveDay) : null,
    };

    // ── Active MRR by month (last 12 months, cumulative by client start date) ──
    const months: { month: string; mrr: number; clients: number }[] = [];
    const [ty, tm] = today.split("-").map(Number);
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(ty, tm - 1 - i, 1));
      const month = d.toISOString().slice(0, 7);
      const endKey = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
      const live = clients.filter((c) => dayKeyOf(new Date(c.startDate)) <= endKey);
      months.push({ month, mrr: live.reduce((n, c) => n + c.monthlyRetainer, 0), clients: live.length });
    }

    // ── Speed to win ──
    const wonDeals = deals.filter((d) => d.stage === "CLOSED_WON" && d.closedAt);
    const avgDaysToWin = wonDeals.length
      ? wonDeals.reduce((n, d) => n + (Date.parse(d.closedAt!) - Date.parse(d.createdAt)) / 86_400_000, 0) / wonDeals.length
      : null;

    return NextResponse.json({
      days,
      daily,
      outcomeTotals,
      calls: {
        total: callsTotal, today: callsToday, previous: prevCalls, spoke, answered,
        booked: outcomeTotals.BOOKED, previousBooked: prevBooked, previousAnswered: prevAnswered, previousSpoke: prevSpoke,
      },
      breakdown,
      coverage,
      funnel,
      byCity,
      months,
      avgDaysToWin,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Analytics failed" }, { status: 500 });
  }
}
