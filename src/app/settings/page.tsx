"use client";

import React, { useEffect, useState } from "react";
import { useCrm } from "@/components/CrmProvider";
import { Button, buttonClass, EmptyState, inputClass, PageHeader, Panel, Status } from "@/components/ui";
import type { ServiceItem } from "@/lib/demo-data";
import type { AppSettings } from "@/lib/settings";
import { dateInputValue, downloadCsv, known, showsMoney } from "@/lib/leads";
import type { Member } from "@/lib/work-types";

/** A labelled field row used by the settings forms. */
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 text-xs text-muted">
      <span className="font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-faint">{hint}</span>}
    </label>
  );
}

/** Calling, pricing and planning defaults shared by both founders. */
function PreferencesPanel() {
  const { settings, saveSettings } = useCrm();
  const [draft, setDraft] = useState<Record<keyof AppSettings, string>>(() => toDraft(settings));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // Pull in changes made elsewhere (the other founder, another tab) unless mid-edit.
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(settings));
  const [lastSeen, setLastSeen] = useState(JSON.stringify(settings));
  useEffect(() => {
    const now = JSON.stringify(settings);
    if (now !== lastSeen) {
      setLastSeen(now);
      if (!dirty) setDraft(toDraft(settings));
    }
  }, [settings, lastSeen, dirty]);

  const set = (k: keyof AppSettings) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setSaved(false);
    setDraft({ ...draft, [k]: e.target.value });
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await saveSettings({
      dailyCallTarget: Number(draft.dailyCallTarget),
      callbackDelayDays: Number(draft.callbackDelayDays),
      bookingDurationMin: Number(draft.bookingDurationMin),
      bookingTime: draft.bookingTime,
      defaultMrr: Number(draft.defaultMrr),
      defaultSetupFee: Number(draft.defaultSetupFee),
      dayCapacityHours: Number(draft.dayCapacityHours),
    });
    setSaving(false);
    setSaved(ok);
  };

  return (
    <form onSubmit={submit}>
      <Panel
        title="Calling and planning"
        actions={saved && !dirty ? <Status tone="ok">Saved for everyone</Status> : undefined}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Daily call target" hint="Shown on Today and Focus as your progress.">
            <input type="number" min={1} max={500} value={draft.dailyCallTarget} onChange={set("dailyCallTarget")} className={`${inputClass} tabular mt-1 w-full`} />
          </Field>
          <Field label="Retry after (days)" hint="No answer and Gatekeeper calls come back after this long.">
            <input type="number" min={1} max={30} value={draft.callbackDelayDays} onChange={set("callbackDelayDays")} className={`${inputClass} tabular mt-1 w-full`} />
          </Field>
          <Field label="Booking length">
            <select value={draft.bookingDurationMin} onChange={set("bookingDurationMin")} className={`${inputClass} mt-1 w-full`}>
              {[15, 30, 45, 60].map((m) => (
                <option key={m} value={m}>{m} minutes</option>
              ))}
            </select>
          </Field>
          <Field label="Usual booking time" hint="Pre-filled in the booking form (UK time for UK numbers).">
            <input type="time" value={draft.bookingTime} onChange={set("bookingTime")} className={`${inputClass} mt-1 w-full`} />
          </Field>
          <Field label="Starting monthly price (£)" hint="Used for new leads until a price is quoted.">
            <input type="number" min={0} value={draft.defaultMrr} onChange={set("defaultMrr")} className={`${inputClass} tabular mt-1 w-full`} />
          </Field>
          <Field label="Starting setup fee (£)">
            <input type="number" min={0} value={draft.defaultSetupFee} onChange={set("defaultSetupFee")} className={`${inputClass} tabular mt-1 w-full`} />
          </Field>
          <Field label="Working day (hours)" hint="Focus warns when planned work goes past this.">
            <input type="number" min={1} max={16} step="0.5" value={draft.dayCapacityHours} onChange={set("dayCapacityHours")} className={`${inputClass} tabular mt-1 w-full`} />
          </Field>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Button type="submit" variant="primary" disabled={saving || !dirty}>
            {saving ? "Saving..." : "Save changes"}
          </Button>
          {dirty && !saving && (
            <Button variant="ghost" onClick={() => setDraft(toDraft(settings))}>
              Discard
            </Button>
          )}
        </div>
      </Panel>
    </form>
  );
}

function toDraft(s: AppSettings): Record<keyof AppSettings, string> {
  return {
    sheetUrl: s.sheetUrl,
    dailyCallTarget: String(s.dailyCallTarget),
    defaultMrr: String(s.defaultMrr),
    defaultSetupFee: String(s.defaultSetupFee),
    callbackDelayDays: String(s.callbackDelayDays),
    bookingDurationMin: String(s.bookingDurationMin),
    bookingTime: s.bookingTime,
    dayCapacityHours: String(s.dayCapacityHours),
  };
}

/** Edit what a service says, its onboarding checklist, or archive it. */
function ServiceRow({ svc, onSaved }: { svc: ServiceItem; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(svc.name);
  const [desc, setDesc] = useState(svc.description);
  const [steps, setSteps] = useState(svc.onboardingSteps.join("\n"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const patch = async (body: object) => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/crm/services", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: svc.id, ...body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save");
      onSaved();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="px-5 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className={`break-words text-sm font-medium ${svc.isActive ? "" : "text-muted line-through"}`}>{svc.name}</div>
          {svc.description && <p className="break-words text-xs text-muted">{svc.description}</p>}
          <p className="text-xs text-faint">
            {svc.onboardingSteps.length} onboarding {svc.onboardingSteps.length === 1 ? "step" : "steps"}
            {!svc.isActive && " · archived"}
          </p>
        </div>
        <Button size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Close" : "Edit"}
        </Button>
      </div>
      {open && (
        <div className="mt-3 space-y-3 rounded-lg border border-line p-4">
          <Field label="Name">
            <input value={name} onChange={(e) => setName(e.target.value)} className={`${inputClass} mt-1 w-full`} />
          </Field>
          <Field label="Description">
            <input value={desc} onChange={(e) => setDesc(e.target.value)} className={`${inputClass} mt-1 w-full`} />
          </Field>
          <Field label="Onboarding checklist" hint="One step per line. New clients get these as their task list.">
            <textarea value={steps} onChange={(e) => setSteps(e.target.value)} rows={5} className={`${inputClass} mt-1 !h-auto w-full py-2`} />
          </Field>
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              disabled={busy || !name.trim()}
              onClick={async () => {
                if (await patch({ name, description: desc, onboardingSteps: steps.split("\n") })) setOpen(false);
              }}
            >
              Save service
            </Button>
            <Button variant={svc.isActive ? "danger" : "secondary"} disabled={busy} onClick={() => void patch({ isActive: !svc.isActive })}>
              {svc.isActive ? "Archive" : "Restore"}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

/** The two people on Focus: names and colours. */
function TeamPanel() {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#2F6F6B");
  const [error, setError] = useState("");

  const load = async () => {
    try {
      const res = await fetch("/api/work?members=1", { cache: "no-store" });
      setMembers((await res.json()).members ?? []);
    } catch {
      setError("Could not load the team.");
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const send = async (body: object) => {
    setError("");
    const res = await fetch("/api/work", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) setError((await res.json().catch(() => ({}))).error || "Could not save");
    await load();
    return res.ok;
  };

  return (
    <Panel title="Team" flush>
      {members === null ? (
        <p className="px-5 py-4 text-sm text-muted">{error || "Loading"}</p>
      ) : (
        <ul className="divide-y divide-line">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-5 py-2.5">
              <input
                type="color"
                aria-label={`${m.name} colour`}
                defaultValue={m.color}
                className="h-7 w-9 shrink-0"
                onBlur={(e) => e.target.value.toLowerCase() !== m.color.toLowerCase() && void send({ op: "editMember", id: m.id, color: e.target.value })}
              />
              <input
                aria-label="Member name"
                defaultValue={m.name}
                className={`${inputClass} flex-1`}
                onBlur={(e) => e.target.value.trim() && e.target.value !== m.name && void send({ op: "editMember", id: m.id, name: e.target.value })}
              />
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-wrap items-center gap-2 border-t border-line p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (name.trim() && (await send({ op: "addMember", name, color }))) setName("");
        }}
      >
        <input type="color" aria-label="New member colour" value={color} onChange={(e) => setColor(e.target.value)} className="h-7 w-9 shrink-0" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a team member" aria-label="New member name" className={`${inputClass} flex-1`} />
        <Button type="submit" disabled={!name.trim()}>Add</Button>
      </form>
      {error && <p role="alert" className="px-5 pb-4 text-xs text-danger">{error}</p>}
    </Panel>
  );
}

interface Health {
  database: boolean;
  counts: { leads: number | null; clients: number | null; calls: number | null };
  migrations: { core: boolean; settings: boolean; routines: boolean };
}

function SystemPanel() {
  const [h, setH] = useState<Health | null>(null);
  const [failed, setFailed] = useState(false);
  const check = async () => {
    setFailed(false);
    try {
      const res = await fetch("/api/health?deep=1", { cache: "no-store" });
      setH(await res.json());
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => {
    void check();
  }, []);
  const row = (label: string, ok: boolean, detail: string) => (
    <li key={label} className="flex flex-col items-start gap-0.5 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5">
      <span>{label}</span>
      <Status tone={ok ? "ok" : "warn"}>{detail}</Status>
    </li>
  );
  return (
    <Panel title="System status" flush actions={<Button size="sm" variant="ghost" onClick={() => void check()}>Check again</Button>}>
      {failed ? (
        <p role="alert" className="px-5 py-4 text-sm text-danger">Could not reach the server.</p>
      ) : !h ? (
        <p className="px-5 py-4 text-sm text-muted">Checking</p>
      ) : (
        <ul className="divide-y divide-line">
          {row("Database", h.database, h.database ? `${h.counts.leads ?? 0} leads, ${h.counts.clients ?? 0} clients, ${h.counts.calls ?? 0} calls` : "Not reachable")}
          {row("Shared settings", h.migrations.settings, h.migrations.settings ? "Ready" : "Run migration 20261216000000 in Supabase")}
          {row("Daily routines", h.migrations.routines, h.migrations.routines ? "Ready" : "Run migration 20261216000000 in Supabase")}
        </ul>
      )}
    </Panel>
  );
}

function ExportPanel() {
  const { leads, clients } = useCrm();
  return (
    <Panel title="Export your data">
      <p className="mb-3 text-sm text-muted">Spreadsheet-ready CSV files, always up to date.</p>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={leads.length === 0}
          onClick={() =>
            downloadCsv(`ata-leads-${dateInputValue()}.csv`, [
              ["Company", "Contact", "Phone", "City", "Area", "Stage", "Next call", "Service", "Monthly price", "Website", "Keyword", "Competitor"],
              ...leads.map((l) => [
                l.companyName, known(l.ownerName), known(l.phone), l.sheetTab, l.areaCity, l.stage,
                l.nextActionAt ? new Date(l.nextActionAt).toLocaleDateString("en-GB") : "",
                l.servicePitch, showsMoney(l.stage) ? l.customMrr : "", l.website, l.keyword, l.competitorName,
              ]),
            ])
          }
        >
          All leads ({leads.length})
        </Button>
        <Button
          disabled={clients.length === 0}
          onClick={() =>
            downloadCsv(`ata-clients-${dateInputValue()}.csv`, [
              ["Company", "City", "Monthly retainer", "Day", "Status", "AI Receptionist live", "Tasks done", "Tasks total"],
              ...clients.map((c) => [
                c.companyName, c.city, c.monthlyRetainer, c.dayCount, c.status, c.aiReceptionistActive ? "Yes" : "No",
                c.tasks.filter((t) => t.completed).length, c.tasks.length,
              ]),
            ])
          }
        >
          All clients ({clients.length})
        </Button>
      </div>
    </Panel>
  );
}

const SHORTCUTS: [string, string][] = [
  ["/", "Search leads from anywhere"],
  ["1  2  3  4  5", "In a lead: No answer, Gatekeeper, Callback, Book, Not interested"],
  ["S", "In a lead: skip to the next lead"],
  ["[", "In a lead: previous lead"],
  ["Esc", "Close the lead panel"],
  ["N", "On Focus: jump to the new task box"],
];

function ShortcutsPanel() {
  return (
    <Panel title="Keyboard shortcuts" flush>
      <ul className="divide-y divide-line">
        {SHORTCUTS.map(([keys, what]) => (
          <li key={keys} className="flex items-center justify-between gap-4 px-5 py-2.5 text-sm">
            <span className="text-muted">{what}</span>
            <kbd className="tabular shrink-0 rounded border border-line-strong bg-subtle px-2 py-0.5 text-xs">{keys}</kbd>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const AUTH_ERRORS: Record<string, string> = {
  missing_google_env:
    "Google OAuth needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env or Vercel environment variables. Public or link-shared Google Sheets already sync without it.",
  oauth_failed:
    "Google sign-in failed. Check that the redirect URI is added in Google Cloud Console and that the client ID and secret are correct, then try again.",
  no_code: "Google sign-in was cancelled before it completed. Try again.",
};

export default function SettingsPage() {
  const { googleAuth: authStatus, refreshAuth, refreshAll, services, addService } = useCrm();
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [banner, setBanner] = useState<{ text: string; error: boolean } | null>(null);

  const [origin, setOrigin] = useState("");
  const [signInFailed, setSignInFailed] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    refreshAuth();
    const params = new URLSearchParams(window.location.search);
    const error = AUTH_ERRORS[params.get("error") ?? ""];
    setSignInFailed(params.get("error") === "oauth_failed");
    if (error) {
      setBanner({ text: error, error: true });
    } else if (params.get("connected") === "1") {
      setBanner({ text: "Google account connected. Sheets and Calendar are now live.", error: false });
    }
  }, [refreshAuth]);

  const disconnectGoogle = async () => {
    setDisconnecting(true);
    try {
      const res = await fetch("/api/auth/status", { method: "DELETE" });
      if (!res.ok) throw new Error();
      setBanner(null);
    } catch {
      setBanner({ text: "Could not disconnect the Google account. Try again.", error: true });
    } finally {
      await refreshAuth();
      setDisconnecting(false);
      setConfirmDisconnect(false);
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || saving) return;
    setSaving(true);
    setFormError(null);
    const result = await addService(newName, newDesc);
    setSaving(false);
    if (result.ok) {
      setNewName("");
      setNewDesc("");
    } else {
      setFormError(result.error ?? "Could not save service");
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" />

      {banner && (
        <div
          role={banner.error ? "alert" : "status"}
          className={`rounded-lg border border-line px-5 py-3 text-sm ${banner.error ? "bg-danger-soft text-danger" : "bg-ok-soft text-ok"}`}
        >
          {banner.text}
        </div>
      )}

      <PreferencesPanel />

      <Panel
        title="Google Sheets and Calendar"
        actions={
          authStatus.loaded && (
            <Status tone={authStatus.connected ? "ok" : "warn"}>
              {authStatus.connected ? "Connected" : "Not connected"}
            </Status>
          )
        }
      >
        {!authStatus.loaded ? (
          <p className="text-sm text-muted">Checking connection...</p>
        ) : authStatus.connected ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 break-words text-sm">
              {confirmDisconnect ? (
                "Disconnect Google? Sheet sync and calendar booking will stop."
              ) : (
                <>
                  Signed in as <span className="font-medium">{authStatus.email ?? "a Google account"}</span>
                </>
              )}
            </p>
            {confirmDisconnect ? (
              <div className="flex gap-2">
                <Button autoFocus onClick={() => setConfirmDisconnect(false)} disabled={disconnecting}>
                  Cancel
                </Button>
                <Button variant="danger" onClick={disconnectGoogle} disabled={disconnecting}>
                  {disconnecting ? "Disconnecting..." : "Yes, disconnect"}
                </Button>
              </div>
            ) : (
              <Button variant="danger" onClick={() => setConfirmDisconnect(true)}>
                Disconnect
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <a href="/api/auth/google" className={buttonClass("primary")}>
              Connect Google account
            </a>
            {(!authStatus.configured || signInFailed) && (
              <div className="space-y-2 border-t border-line pt-4 text-sm text-muted">
                <p className="font-medium text-ink">Google OAuth setup</p>
                <p>
                  Add <code className="text-ink">GOOGLE_CLIENT_ID</code> and{" "}
                  <code className="text-ink">GOOGLE_CLIENT_SECRET</code> from Google Cloud Console to .env or Vercel,
                  with this redirect URI:
                </p>
                <code className="block break-all rounded-md bg-subtle px-3 py-2 text-xs text-ink">
                  {`${origin || "https://your-domain"}/api/auth/callback/google`}
                </code>
              </div>
            )}
          </div>
        )}
      </Panel>

      <Panel flush title="Services" actions={<span className="text-xs text-muted">Priced per deal</span>}>
        {services.length === 0 ? (
          <EmptyState title="No services yet" />
        ) : (
          <ul className="divide-y divide-line">
            {services.map((svc) => (
              <ServiceRow key={`${svc.id}-${svc.name}-${svc.isActive}`} svc={svc} onSaved={() => void refreshAll()} />
            ))}
          </ul>
        )}

        <form onSubmit={handleAddService} className="space-y-2 border-t border-line p-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Service name"
              aria-label="Service name"
              className={`${inputClass} sm:w-52`}
            />
            <input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short description"
              aria-label="Short description"
              className={`${inputClass} sm:flex-1`}
            />
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? "Saving..." : "Add service"}
            </Button>
          </div>
          {formError && (
            <p role="alert" className="text-xs text-danger">
              {formError}
            </p>
          )}
        </form>
      </Panel>

      <TeamPanel />
      <ExportPanel />
      <ShortcutsPanel />
      <SystemPanel />
    </div>
  );
}
