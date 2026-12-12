"use client";

import React from "react";
import Link from "next/link";
import { useCrm } from "@/components/CrmProvider";
import { CheckCircle2, Circle, Sparkles } from "lucide-react";

export default function OnboardingPage() {
  const { clients, toggleOnboardingTask } = useCrm();

  const toggleTask = (clientId: string, taskId: string) => {
    toggleOnboardingTask(clientId, taskId);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
          Client Onboarding & 60-Day Sprint
        </h1>
        <p className="text-xs text-muted mt-1">
          Track Top-3 rankings in 60 days and trigger the AI Receptionist upsell.
        </p>
      </div>

      {clients.length === 0 ? (
        <div className="bento-card p-8 text-center space-y-3">
          <div className="text-sm font-semibold text-ink">
            No clients in onboarding yet
          </div>
          <p className="text-xs text-muted max-w-md mx-auto">
            Only deals moved to <strong className="text-ink">Won → Onboarding</strong> in the Sales Pipeline appear here for their 60-day Top-3 sprint.
          </p>
          <Link
            href="/pipeline"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent/90 transition"
          >
            Open Sales Pipeline
          </Link>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {clients.map((client) => {
          const done = client.tasks.filter((t) => t.completed).length;
          const pct = client.targetDays
            ? Math.min(100, Math.round((client.dayCount / client.targetDays) * 100))
            : 0;

          return (
            <div
              key={client.id}
              className="bento-card p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2 min-h-[42px]">
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-ink truncate">
                      {client.companyName}
                    </h2>
                    <p className="text-[11px] text-muted truncate">
                      {client.ownerName} · {client.areaCity}
                    </p>
                  </div>
                  <span className="font-mono-num text-xs font-semibold text-accent whitespace-nowrap shrink-0">
                    £{client.monthlyRetainer.toLocaleString()}/mo
                  </span>
                </div>

                {/* 60-Day Top-3 Progress */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-muted">
                      Day {client.dayCount} of {client.targetDays}
                    </span>
                    <span className="text-ok font-medium">
                      {client.aiReceptionistActive
                        ? "AI Receptionist Live"
                        : client.status === "UPSELL_READY"
                          ? "Ready for AI Pitch"
                          : `${done}/${client.tasks.length} tasks`}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-line rounded-full overflow-hidden">
                    <div
                      className="h-full bg-accent rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Checklist */}
                <div className="space-y-2 pt-2 border-t border-line">
                  {client.tasks.map((task) => (
                    <button
                      key={task.id}
                      onClick={() => toggleTask(client.id, task.id)}
                      aria-pressed={task.completed}
                      className="w-full flex items-center gap-2 text-left text-xs text-ink hover:text-accent"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-ok shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-muted shrink-0" />
                      )}
                      <span
                        className={
                          task.completed ? "line-through text-muted" : ""
                        }
                      >
                        {task.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {!client.aiReceptionistActive && (
                <div className="pt-2 border-t border-line flex items-center justify-between">
                  <span className="text-[11px] text-muted">
                    Next: AI Receptionist
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-accent-soft text-accent text-[10px] font-semibold whitespace-nowrap">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    Day-60 Upsell
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}
