"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { useCrm } from "@/components/CrmProvider";
import { ClientOnboardingRecord } from "@/lib/demo-data";
import { LeadDrawer } from "@/components/LeadDrawer";
import { citiesOf, sameTab } from "@/lib/leads";
import { Button, EmptyState, PageHeader, Panel, Progress, StatStrip, Status, Toast, buttonClass, money } from "@/components/ui";

// The bootstrap route fills a missing contact name with these; they are not real people.
const PLACEHOLDER_OWNERS = ["Owner", "Owner / Director"];

const isUpsellReady = (c: ClientOnboardingRecord) => c.status === "UPSELL_READY" && !c.aiReceptionistActive;

function ClientStatus({ client }: { client: ClientOnboardingRecord }) {
  if (client.aiReceptionistActive) return <Status tone="ok">AI Receptionist live</Status>;
  if (isUpsellReady(client)) return <Status tone="warn">Upsell ready: pitch AI Receptionist</Status>;
  if (client.status === "TOP_3_ACHIEVED") return <Status tone="ok">Top 3 achieved</Status>;
  return <Status tone="accent">{client.status === "SPRINT_60_DAY" ? "In sprint" : "Onboarding"}</Status>;
}

export default function ClientsPage() {
  const { clients: allClients, leads, updateLead, updateClient, toggleOnboardingTask, leadsLoaded, city, setCity } = useCrm();
  const [openLead, setOpenLead] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const cities = useMemo(() => citiesOf(leads), [leads]);
  const clients = useMemo(
    () => (city ? allClients.filter((c) => sameTab(c.city, city)) : allClients),
    [allClients, city]
  );

  const sorted = [...clients].sort(
    (a, b) => Number(isUpsellReady(b)) - Number(isUpsellReady(a)) || b.dayCount - a.dayCount
  );
  const retainer = clients.reduce((sum, c) => sum + c.monthlyRetainer, 0);
  const ready = clients.filter(isUpsellReady).length;
  const openTasks = clients.reduce((sum, c) => sum + c.tasks.filter((t) => !t.completed).length, 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Clients" meta={city ? <span>{city}</span> : undefined} />

      {cities.length > 1 && (
        <div role="group" aria-label="City" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {["", ...cities].map((c) => (
            <button
              key={c || "all"}
              type="button"
              aria-pressed={city === c}
              onClick={() => setCity(c)}
              className={`h-7 shrink-0 whitespace-nowrap rounded-md border px-3 text-xs font-medium max-md:h-9 ${
                city === c ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              {c || "All cities"}{" "}
              <span className="tabular opacity-70">
                {allClients.filter((cl) => !c || sameTab(cl.city, c)).length}
              </span>
            </button>
          ))}
        </div>
      )}

      {!leadsLoaded ? (
        <p role="status" className="text-sm text-muted">Loading</p>
      ) : clients.length === 0 ? (
        <Panel flush>
          <EmptyState
            title={city && allClients.length > 0 ? `No clients in ${city}` : "No clients yet"}
            body={
              city && allClients.length > 0
                ? "Pick another city above, or choose All cities."
                : "Deals moved to Won in the pipeline appear here for their 60-day sprint."
            }
            action={
              <Link href="/pipeline" className={buttonClass("primary")}>
                Open pipeline
              </Link>
            }
          />
        </Panel>
      ) : (
        <>
          <StatStrip
            items={[
              { label: "Clients", value: clients.length },
              { label: "Monthly retainer", value: money(retainer) },
              { label: "Upsell ready", value: ready },
              { label: "Open tasks", value: openTasks },
            ]}
          />

          <Panel title="60-day sprint" flush className="overflow-hidden">
            <ul className="divide-y divide-line">
              {sorted.map((client) => {
                const done = client.tasks.filter((t) => t.completed).length;
                const pct = client.targetDays ? (client.dayCount / client.targetDays) * 100 : 0;
                const upsell = isUpsellReady(client);
                const details = [
                  PLACEHOLDER_OWNERS.includes(client.ownerName) ? "" : client.ownerName,
                  client.city,
                ].filter(Boolean).join(", ");
                const pending = client.id.startsWith("opt-");

                return (
                  <li
                    key={client.id}
                    className={`grid gap-4 border-l-2 p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-8 ${
                      upsell ? "border-l-warn-bar bg-warn-soft/40" : "border-l-transparent"
                    }`}
                  >
                    <div className="min-w-0 space-y-2">
                      <div>
                        <h3 className="break-words text-base font-semibold">{client.companyName}</h3>
                        {details && <p className="text-xs text-muted">{details}</p>}
                      </div>
                      <p className="tabular text-sm font-medium">{money(client.monthlyRetainer)}/mo</p>
                      <ClientStatus client={client} />
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <Button size="sm" onClick={() => setOpenLead(client.companyId)}>
                          Open lead
                        </Button>
                        <Button
                          size="sm"
                          disabled={pending}
                          onClick={() => void updateClient(client.id, { aiReceptionistActive: !client.aiReceptionistActive })}
                        >
                          {client.aiReceptionistActive ? "AI Receptionist off" : "AI Receptionist live"}
                        </Button>
                        {client.status !== "TOP_3_ACHIEVED" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={pending}
                            onClick={() => void updateClient(client.id, { status: "TOP_3_ACHIEVED" })}
                          >
                            Top 3 reached
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="min-w-0 space-y-3">
                      <div className="space-y-1.5">
                        <div className="tabular flex items-center justify-between gap-3 text-xs">
                          <span className="font-medium">
                            Day {client.dayCount} of {client.targetDays}
                          </span>
                          <span className="text-muted">
                            {done} of {client.tasks.length} tasks done
                          </span>
                        </div>
                        <Progress pct={pct} tone={upsell ? "warn" : "accent"} />
                      </div>

                      {client.tasks.length > 0 && (
                        <div className="grid gap-x-6 xl:grid-cols-2">
                          {client.tasks.map((task) => (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => void toggleOnboardingTask(client.id, task.id)}
                              aria-pressed={task.completed}
                              className="flex items-start gap-2 rounded-md py-1 text-left text-sm hover:text-accent max-md:py-2"
                            >
                              {task.completed ? (
                                <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                              ) : (
                                <Circle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-faint" />
                              )}
                              <span className={task.completed ? "text-muted line-through" : ""}>{task.title}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </>
      )}

      <LeadDrawer
        lead={leads.find((l) => l.id === openLead) ?? null}
        onClose={() => setOpenLead(null)}
        onUpdateLead={(u, note) => void updateLead(u, note)}
        onNotify={setNotice}
      />
      <Toast message={notice} />
    </div>
  );
}
