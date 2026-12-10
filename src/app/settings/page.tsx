"use client";

import React, { useEffect, useState } from "react";
import { DEFAULT_SERVICES, ServiceItem } from "@/lib/demo-data";
import { Plus, Layers, Link2, CheckCircle2, AlertCircle } from "lucide-react";

export default function SettingsPage() {
  const [services, setServices] = useState<ServiceItem[]>(DEFAULT_SERVICES);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [authStatus, setAuthStatus] = useState<{
    configured: boolean;
    connected: boolean;
    email: string | null;
  }>({ configured: false, connected: false, email: null });
  const [banner, setBanner] = useState<string | null>(null);

  const loadStatus = () => {
    fetch("/api/auth/status")
      .then((r) => r.json())
      .then((d) => setAuthStatus(d))
      .catch(() => {});
  };

  useEffect(() => {
    loadStatus();
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "missing_google_env") {
      setBanner(
        "Google OAuth needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your .env file (or Vercel Environment Variables). Note: Public/link-shared Google Sheets already sync without OAuth!"
      );
    } else if (params.get("connected") === "1") {
      setBanner("Google Account connected! Sheets & Calendar are now live.");
    }
  }, []);

  const disconnectGoogle = async () => {
    await fetch("/api/auth/status", { method: "DELETE" });
    loadStatus();
  };

  const addService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setServices((prev) => [
      ...prev,
      {
        id: `svc-${Date.now()}`,
        name: newName.trim(),
        slug: newName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        description: newDesc.trim() || "Custom ATA Consulting service.",
        defaultBillingType: "MONTHLY",
        isActive: true,
        onboardingSteps: ["Kickoff call booked", "Access collected", "Live"],
      },
    ]);
    setNewName("");
    setNewDesc("");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          Services Catalog & Google Connection
        </h1>
        <p className="text-xs text-[#8E9BB8] mt-1">
          Connect Google Sheets & Calendar, and manage ATA Consulting&apos;s
          extensible service catalog.
        </p>
      </div>

      {banner && (
        <div className="p-4 rounded-2xl bg-[#162447] border border-[#3B6EFF]/45 text-xs text-[#E2E8F0]">
          {banner}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Google OAuth Connection Card */}
        <div className="lg:col-span-5 bento-card p-5 space-y-4 h-fit">
          <div className="flex items-center justify-between pb-3 border-b border-[#3B6EFF]/15">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#60A5FA]" />
              <span className="text-sm font-semibold text-white">
                Google Sheets & Calendar
              </span>
            </div>
            {authStatus.connected ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#193524] text-[#6EE7A0] text-[10px] font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#162447] text-[#60A5FA] text-[10px] font-semibold">
                <AlertCircle className="w-3 h-3" />
                Not Connected
              </span>
            )}
          </div>

          {authStatus.connected ? (
            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#090D1C] border border-[#6EE7A0]/25 text-[#D4DCF0]">
                Signed in as <strong className="text-white">{authStatus.email}</strong>
                <div className="text-[11px] text-[#8E9BB8] mt-1">
                  Google Sheets & Google Calendar scopes active.
                </div>
              </div>
              <button
                onClick={disconnectGoogle}
                className="w-full py-2.5 rounded-xl bg-[#141D36] border border-[#3B6EFF]/25 text-xs text-[#D4DCF0] hover:text-white"
              >
                Disconnect Google Account
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <a
                href="/api/auth/google"
                className="w-full py-2.5 rounded-xl bg-[#3B6EFF] text-white text-xs font-semibold hover:bg-[#2E5CE6] flex items-center justify-center gap-2 transition shadow-[0_0_20px_rgba(59,110,255,0.35)]"
              >
                Connect Google Account (Sheets + Calendar)
              </a>

              {!authStatus.configured && (
                <div className="p-3.5 rounded-xl bg-[#090D1C] border border-[#3B6EFF]/20 text-[#A1AEC9] space-y-1.5">
                  <div className="font-semibold text-white">
                    One-Time Env Setup (.env / Vercel)
                  </div>
                  <p>
                    Add <code className="text-[#60A5FA]">GOOGLE_CLIENT_ID</code>{" "}
                    and <code className="text-[#60A5FA]">GOOGLE_CLIENT_SECRET</code>{" "}
                    from Google Cloud Console with redirect URI:
                  </p>
                  <code className="block bg-[#060813] p-2 rounded-lg text-[11px] text-[#6EE7A0] break-all">
                    http://localhost:3000/api/auth/callback/google
                  </code>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Service Catalog */}
        <div className="lg:col-span-7 bento-card p-5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#3B6EFF]/15">
            <Layers className="w-4 h-4 text-[#60A5FA]" />
            <span className="text-sm font-semibold text-white">
              ATA Consulting Services (Custom Pricing)
            </span>
          </div>

          <div className="space-y-3">
            {services.map((svc) => (
              <div
                key={svc.id}
                className="p-4 rounded-2xl bg-[#090D1C] border border-[#3B6EFF]/20 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    {svc.name}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#162447] text-[#60A5FA] text-[10px] font-semibold">
                    Custom Pricing
                  </span>
                </div>
                <p className="text-xs text-[#8E9BB8]">{svc.description}</p>
              </div>
            ))}
          </div>

          <form
            onSubmit={addService}
            className="pt-3 border-t border-[#3B6EFF]/15 space-y-3"
          >
            <div className="text-xs font-semibold text-white">
              + Add Future Service
            </div>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Service name (e.g. Paid Ads Management)"
              className="w-full bg-[#060813] border border-[#3B6EFF]/25 rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#7C88A6] focus:outline-none focus:border-[#3B6EFF]"
            />
            <input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short description..."
              className="w-full bg-[#060813] border border-[#3B6EFF]/25 rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#7C88A6] focus:outline-none focus:border-[#3B6EFF]"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-white text-[#0B1021] text-xs font-semibold hover:bg-[#E2E8F0] inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Service
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
