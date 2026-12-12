# ATA Consulting CRM

Vercel-hostable agency CRM for **ATA Consulting** featuring:
- **Warm Linen + Teal (`#2F6F6B`) Bento UI**
- **Overview Command Center**: Active MRR, Active Clients, Sheet Leads, Day-60 AI Upsell Ready, Revenue Bar Chart, My Day (Google Calendar), and Services Breakdown
- **Direct Google Sheets Cold-Call Sync**: Pull leads from your `HVAC UK Leads` sheet without re-entering data
- **Client Onboarding & 60-Day Top-3 Sprint**: Tracks Top-3 achievement in 60 days and triggers the **AI Receptionist** upsell
- **Extensible Service Catalog**: Pre-configured with `Local SEO, AEO & GEO` and `AI Automation — AI Receptionist` with custom per-client pricing

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in:
   - `DATABASE_URL` (Neon or Supabase PostgreSQL)
   - `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` (with Google Sheets & Calendar scopes)
   - `NEXTAUTH_SECRET`
3. Push schema & seed core services:
   ```bash
   npm run db:push
   npm run db:seed
   ```
4. Run locally or deploy to **Vercel**:
   ```bash
   npm run dev
   ```

## Daily Focus
Shared daily task board at /work with timers, 30-minute check-ins, wrap-up and insights.

1. Run `npm run db:push` once against the production database (direct connection, port 5432).
2. Optional: set NEXT_PUBLIC_TEAM_TZ (default Asia/Kolkata).
