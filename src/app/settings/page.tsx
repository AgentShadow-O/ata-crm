"use client";

import React, { useEffect, useState } from "react";
import { useCrm } from "@/components/CrmProvider";
import { Plus, Layers, Link2, CheckCircle2, AlertCircle } from "lucide-react";

export default function SettingsPage() {
  const { googleAuth: authStatus, refreshAuth, services, addService } = useCrm();
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [banner, setBanner] = useState<string | null>(null);

  const [origin, setOrigin] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    refreshAuth();
    const params = new URLSearchParams(window.location.search);
    const error = params.get("error");
    if (error === "missing_google_env") {
      setBanner(
        "Google OAuth needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your .env file (or Vercel Environment Variables). Note: Public/link-shared Google Sheets already sync without OAuth!"
      );
    } else if (error === "oauth_failed") {
      setBanner(
        "Google sign-in failed. Check that the redirect URI below is added in Google Cloud Console and that the client ID/secret are correct, then try again."
      );
    } else if (error === "no_code") {
      setBanner("Google sign-in was cancelled before it completed. Please try again.");
    } else if (params.get("connected") === "1") {
      setBanner("Google Account connected! Sheets & Calendar are now live.");
    }
  }, [refreshAuth]);

  const disconnectGoogle = async () => {
    try {
      await fetch("/api/auth/status", { method: "DELETE" });
    } finally {
      await refreshAuth();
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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
          Services Catalog & Google Connection
        </h1>
        <p className="text-xs text-muted mt-1">
          Connect Google Sheets & Calendar, and manage ATA Consulting&apos;s
          extensible service catalog.
        </p>
      </div>

      {banner && (
        <div className="p-4 rounded-2xl bg-accent-soft border border-line text-xs text-ink">
          {banner}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Google OAuth Connection Card */}
        <div className="lg:col-span-5 bento-card p-5 space-y-4 h-fit">
          <div className="flex items-center justify-between pb-3 border-b border-line">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-accent" />
              <span className="text-sm font-semibold text-ink">
                Google Sheets & Calendar
              </span>
            </div>
            {authStatus.connected ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-ok-soft text-ok text-[10px] font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-accent-soft text-accent text-[10px] font-semibold">
                <AlertCircle className="w-3 h-3" />
                Not Connected
              </span>
            )}
          </div>

          {authStatus.connected ? (
            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-subtle border border-ok/30 text-ink">
                Signed in as <strong className="text-ink">{authStatus.email}</strong>
                <div className="text-[11px] text-muted mt-1">
                  Google Sheets & Google Calendar scopes active.
                </div>
              </div>
              <button
                onClick={disconnectGoogle}
                className="w-full py-2.5 rounded-xl bg-subtle border border-line text-xs text-ink hover:bg-accent-soft"
              >
                Disconnect Google Account
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <a
                href="/api/auth/google"
                className="w-full py-2.5 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent-hover flex items-center justify-center gap-2 transition shadow-sm"
              >
                Connect Google Account (Sheets + Calendar)
              </a>

              {!authStatus.configured && (
                <div className="p-3.5 rounded-xl bg-subtle border border-line text-muted space-y-1.5">
                  <div className="font-semibold text-ink">
                    One-Time Env Setup (.env / Vercel)
                  </div>
                  <p>
                    Add <code className="text-accent">GOOGLE_CLIENT_ID</code>{" "}
                    and <code className="text-accent">GOOGLE_CLIENT_SECRET</code>{" "}
                    from Google Cloud Console with redirect URI:
                  </p>
                  <code className="block bg-canvas p-2 rounded-lg text-[11px] text-ok break-all">
                    {`${origin || "https://your-domain"}/api/auth/callback/google`}
                  </code>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Service Catalog */}
        <div className="lg:col-span-7 bento-card p-5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-line">
            <Layers className="w-4 h-4 text-accent" />
            <span className="text-sm font-semibold text-ink">
              ATA Consulting Services (Custom Pricing)
            </span>
          </div>

          <div className="space-y-3">
            {services.map((svc) => (
              <div
                key={svc.id}
                className="p-4 rounded-2xl bg-subtle border border-line space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-ink">
                    {svc.name}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-accent-soft text-accent text-[10px] font-semibold">
                    Custom Pricing
                  </span>
                </div>
                <p className="text-xs text-muted">{svc.description}</p>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddService}
            className="pt-3 border-t border-line space-y-3"
          >
            <div className="text-xs font-semibold text-ink">
              + Add Future Service
            </div>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Service name (e.g. Paid Ads Management)"
              className="w-full bg-surface border border-line rounded-xl px-3.5 py-2 text-xs text-ink placeholder-muted/70 focus:outline-none focus:border-accent"
            />
            <input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short description..."
              className="w-full bg-surface border border-line rounded-xl px-3.5 py-2 text-xs text-ink placeholder-muted/70 focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-accent text-white disabled:opacity-60 text-xs font-semibold hover:bg-accent-hover inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Add Service"}
            </button>
            {formError && (
              <p role="alert" className="text-[11px] text-danger">
                {formError}
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
