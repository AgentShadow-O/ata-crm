"use client";

import React, { useEffect, useState } from "react";
import { useCrm } from "@/components/CrmProvider";
import { Button, buttonClass, EmptyState, inputClass, PageHeader, Panel, Status } from "@/components/ui";

const AUTH_ERRORS: Record<string, string> = {
  missing_google_env:
    "Google OAuth needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env or Vercel environment variables. Public or link-shared Google Sheets already sync without it.",
  oauth_failed:
    "Google sign-in failed. Check that the redirect URI is added in Google Cloud Console and that the client ID and secret are correct, then try again.",
  no_code: "Google sign-in was cancelled before it completed. Try again.",
};

export default function SettingsPage() {
  const { googleAuth: authStatus, refreshAuth, services, addService } = useCrm();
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
              <li key={svc.id} className="break-words px-5 py-3">
                <div className="text-sm font-medium">{svc.name}</div>
                {svc.description && <p className="text-xs text-muted">{svc.description}</p>}
              </li>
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
    </div>
  );
}
