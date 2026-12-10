"use client";

import React, { useState } from "react";
import { INITIAL_CLIENTS, ClientOnboardingRecord } from "@/lib/demo-data";
import { CheckCircle2, Circle, Sparkles } from "lucide-react";

export default function OnboardingPage() {
  const [clients, setClients] =
    useState<ClientOnboardingRecord[]>(INITIAL_CLIENTS);

  const toggleTask = (clientId: string, taskId: string) => {
    setClients((prev) =>
      prev.map((c) => {
        if (c.id !== clientId) return c;
        return {
          ...c,
          tasks: c.tasks.map((t) =>
            t.id === taskId ? { ...t, completed: !t.completed } : t
          ),
        };
      })
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          Client Onboarding & 60-Day Sprint
        </h1>
        <p className="text-xs text-[#8E8E98] mt-1">
          Track Top-3 rankings in 60 days and trigger the AI Receptionist upsell.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {clients.map((client) => {
          const done = client.tasks.filter((t) => t.completed).length;
          const pct = Math.min(
            100,
            Math.round((client.dayCount / client.targetDays) * 100)
          );

          return (
            <div
              key={client.id}
              className="bento-card p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      {client.companyName}
                    </h2>
                    <p className="text-[11px] text-[#8E8E98]">
                      {client.ownerName} · {client.areaCity}
                    </p>
                  </div>
                  <span className="font-mono-num text-xs font-semibold text-[#60A5FA]">
                    £{client.monthlyRetainer.toLocaleString()}/mo
                  </span>
                </div>

                {/* 60-Day Top-3 Progress */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#A1A1AA]">
                      Day {client.dayCount} of {client.targetDays}
                    </span>
                    <span className="text-[#6EE7A0] font-medium">
                      {client.aiReceptionistActive
                        ? "AI Receptionist Live"
                        : client.status === "UPSELL_READY"
                          ? "Ready for AI Pitch"
                          : `${done}/${client.tasks.length} tasks`}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[#242429] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#3B6EFF] rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Checklist */}
                <div className="space-y-2 pt-2 border-t border-[#242429]">
                  {client.tasks.map((task) => (
                    <button
                      key={task.id}
                      onClick={() => toggleTask(client.id, task.id)}
                      className="w-full flex items-center gap-2 text-left text-xs text-[#D4D4D8] hover:text-white"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#6EE7A0] shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-[#52525B] shrink-0" />
                      )}
                      <span
                        className={
                          task.completed ? "line-through text-[#71717A]" : ""
                        }
                      >
                        {task.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {!client.aiReceptionistActive && (
                <div className="pt-2 border-t border-[#242429] flex items-center justify-between">
                  <span className="text-[11px] text-[#8E8E98]">
                    Next: AI Receptionist
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#162447] text-[#60A5FA] text-[10px] font-semibold">
                    <Sparkles className="w-3 h-3" />
                    Day-60 Upsell
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
