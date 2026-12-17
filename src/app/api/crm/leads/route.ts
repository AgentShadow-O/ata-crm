import { NextRequest, NextResponse } from "next/server";
import { check, CLIENT_SELECT, db, must, toClientDto, type ClientWithRelations, type DealRow, type ServiceRow } from "@/lib/supabase";
import { LeadRecord } from "@/lib/demo-data";
import { loadSettings } from "@/lib/settings-server";
import { CALL_OUTCOMES, CallOutcome, endsFollowUp, stageForOutcome } from "@/lib/leads";
import { isLeadTab } from "@/lib/sheetLayout";

export const maxDuration = 60;

const MAX_LEADS = 1000;

const STAGES: LeadRecord["stage"][] = [
  "SHEET_LEAD",
  "ATTEMPTING",
  "CONNECTED",
  "CALL_BOOKED",
  "PROPOSAL",
  "CLOSED_WON",
  "CLOSED_LOST",
];

export async function POST(req: NextRequest) {
  try {
    const { leads, spreadsheetId } = (await req.json()) as {
      leads: LeadRecord[];
      spreadsheetId?: string;
    };
    if (!Array.isArray(leads) || leads.length === 0) {
      return NextResponse.json({ error: "leads array required" }, { status: 400 });
    }

    const slice = leads.filter((l) => isLeadTab(l.sheetTab ?? "")).slice(0, MAX_LEADS);
    const tabName = slice[0]?.sheetTab || "Manchester";

    const sb = db();
    const settings = await loadSettings();

    // Single query to find already-saved companies in this tab of this sheet. Scoping by sheet means
    // two sheets that both have a "Manchester" tab can never be mistaken for each other.
    let existingQuery = sb.from("Company").select("id,name").eq("sheetTabName", tabName);
    if (spreadsheetId) existingQuery = existingQuery.eq("sheetSourceId", spreadsheetId);
    const existingCompanies = must(await existingQuery.limit(5000)) as { id: string; name: string }[];
    const existingByName = new Map(
      existingCompanies.map((c) => [c.name.toLowerCase(), c.id])
    );

    // Skip companies already saved AND duplicate names inside this batch.
    const seen = new Set<string>();
    const toCreate = slice.filter((l) => {
      const key = l.companyName.toLowerCase();
      if (existingByName.has(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // Keep sheet row numbers current for companies we already have (one call).
    const moved = slice
      .filter((l) => existingByName.has(l.companyName.toLowerCase()))
      .map((l) => ({ id: existingByName.get(l.companyName.toLowerCase())!, sheetRowNumber: l.sheetRow }));
    if (moved.length) check(await sb.rpc("crm_update_sheet_rows", { p_rows: moved }));

    // Create company + contact + deal for each new lead, atomically per batch.
    const BATCH = 200;
    for (let i = 0; i < toCreate.length; i += BATCH) {
      check(
        await sb.rpc("crm_create_leads", {
          p_leads: toCreate.slice(i, i + BATCH).map((lead) => ({
            name: lead.companyName,
            areaCity: lead.areaCity,
            website: lead.website || null,
            competitorName: lead.competitorName || null,
            keyword: lead.keyword || null,
            sheetSourceId: spreadsheetId || null,
            sheetTabName: lead.sheetTab,
            sheetRowNumber: lead.sheetRow,
            ownerName: lead.ownerName || "Owner / Director",
            phone: lead.phone,
            phoneType: lead.phoneType || "UNKNOWN",
            title: lead.servicePitch || "Local SEO, AEO & GEO",
            stage: lead.stage || "SHEET_LEAD",
            customMrr: lead.customMrr || 0,
            customSetupFee: lead.customSetupFee || 0,
          })),
        })
      );
    }

    return NextResponse.json({
      ok: true,
      created: toCreate.length,
      total: slice.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Save leads failed" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      companyId: string;
      stage?: LeadRecord["stage"];
      servicePitch?: string;
      customMrr?: number;
      note?: string;
      outcome?: CallOutcome;
      nextActionAt?: string | null;
    };
    const { companyId, servicePitch, customMrr, note, outcome, nextActionAt } = body;

    if (!companyId) {
      return NextResponse.json({ error: "companyId required" }, { status: 400 });
    }
    if (body.stage && !STAGES.includes(body.stage)) {
      return NextResponse.json({ error: "Unknown stage" }, { status: 400 });
    }
    if (outcome && !CALL_OUTCOMES.some((o) => o.value === outcome)) {
      return NextResponse.json({ error: "Unknown call outcome" }, { status: 400 });
    }
    if (nextActionAt && Number.isNaN(Date.parse(nextActionAt))) {
      return NextResponse.json({ error: "nextActionAt must be an ISO date or null" }, { status: 400 });
    }

    const sb = db();
    const settings = await loadSettings();
    const { data: company } = await sb.from("Company").select("id").eq("id", companyId).maybeSingle();
    if (!company) {
      // Not-yet-saved lead: nothing to persist.
      return NextResponse.json({ ok: true, persisted: false });
    }

    const deal = (
      await sb.from("Deal").select("*").eq("companyId", companyId).order("createdAt", { ascending: true }).limit(1).maybeSingle()
    ).data as DealRow | null;
    // A call outcome must never pull a won client back and drop their onboarding.
    if (outcome && deal?.stage === "CLOSED_WON") {
      return NextResponse.json(
        { error: "This lead is already a client, so a call outcome can't change its stage." },
        { status: 409 }
      );
    }

    const stage = outcome ? stageForOutcome(outcome) : body.stage;
    const stageChanged = Boolean(stage && deal && stage !== deal.stage);

    // undefined = leave the date alone.
    let nextActionDate: Date | null | undefined;
    if (outcome) {
      nextActionDate = endsFollowUp(stage!)
        ? null
        : new Date(nextActionAt ?? Date.now() + settings.callbackDelayDays * 86_400_000);
    } else if (nextActionAt !== undefined) {
      nextActionDate = nextActionAt === null ? null : new Date(nextActionAt);
    } else if (stageChanged && endsFollowUp(stage!)) {
      nextActionDate = null;
    }

    if (deal) {
      const data: Record<string, unknown> = {
        ...(stageChanged
          ? {
              stage,
              closedAt: stage === "CLOSED_WON" || stage === "CLOSED_LOST" ? new Date().toISOString() : null,
            }
          : {}),
        ...(servicePitch ? { title: servicePitch } : {}),
        ...(typeof customMrr === "number" && Number.isFinite(customMrr) ? { customMrr } : {}),
        ...(nextActionDate !== undefined ? { nextActionDate: nextActionDate ? nextActionDate.toISOString() : null } : {}),
      };
      if (Object.keys(data).length) {
        check(await sb.from("Deal").update(data).eq("id", deal.id));
      }
    }

    // MRR is summed from client retainers, so a new price has to reach them too.
    if (typeof customMrr === "number" && Number.isFinite(customMrr)) {
      check(await sb.from("ClientProfile").update({ monthlyRetainer: customMrr }).eq("companyId", companyId));
    }

    // Moving a deal away from won removes onboarding.
    if (stageChanged && stage !== "CLOSED_WON") {
      check(await sb.from("ClientProfile").delete().eq("companyId", companyId));
    }

    const type = outcome ? "COLD_CALL" : stageChanged ? "STAGE_CHANGE" : note ? "NOTE" : null;
    if (type) {
      check(
        await sb.from("Activity").insert({ companyId, type, outcome: outcome ?? null, notes: note || null })
      );
    }

    // Winning a deal turns the company into an onboarding client.
    let syncedClient: ClientWithRelations | null = null;
    if (stage === "CLOSED_WON") {
      const loadClient = async () =>
        (await sb.from("ClientProfile").select(CLIENT_SELECT).eq("companyId", companyId).maybeSingle())
          .data as ClientWithRelations | null;
      syncedClient = await loadClient();
      if (!syncedClient) {
        const mrr =
          typeof customMrr === "number" && Number.isFinite(customMrr)
            ? customMrr
            : (deal?.customMrr ?? 0);
        const service = (
          await sb.from("Service").select("*").eq("isActive", true).order("createdAt", { ascending: true }).limit(1).maybeSingle()
        ).data as ServiceRow | null;
        const steps = service?.onboardingSteps?.length
          ? service.onboardingSteps
          : ["Kickoff call booked", "Access collected", "Live"];
        check(
          await sb.rpc("crm_create_client", {
            p_company: companyId,
            p_mrr: mrr,
            p_target: new Date(Date.now() + 60 * 86_400_000).toISOString(),
            p_service_name: service?.name ?? null,
            p_steps: steps,
          })
        );
        syncedClient = await loadClient();
      }
    }

    return NextResponse.json({
      ok: true,
      client: syncedClient ? toClientDto(syncedClient) : null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update lead failed" },
      { status: 500 }
    );
  }
}
