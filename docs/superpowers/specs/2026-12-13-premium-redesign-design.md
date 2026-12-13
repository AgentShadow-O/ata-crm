# ATA CRM: premium redesign + daily-workflow fixes

**Why:** the UI reads as machine-generated. The team wants a tool that looks like it
belongs to a serious agency and makes the daily call routine faster.

**Approaches:** (a) swap colours/fonts only: fast, keeps the generated-looking layout.
(b) one shared design system, then restyle each page on it: chosen.
(c) adopt a component library: new dependency, its own generic look.

**Non-goals:** no schema changes, no new dependencies, no demo data, no auth (reported separately).

## Design rules (every page)

Character: a quiet, dense operations tool. Confident hierarchy, lots of alignment,
very little decoration. Warm Linen canvas, deep teal sidebar, teal used only for
primary actions and active state.

Remove on sight:
- text-[10px] / text-[11px] and uppercase tracked micro-labels
- pill badges next to numbers; filler badges ("Synced", "Live", "Google Cal")
- round arrow buttons on cards; overlapping circles; donut charts
- coloured header strips on stat cards; rounded-2xl / rounded-full boxes
- greetings, marketing subtitles, explanatory paragraphs under titles
- emoji, unicode arrows as icons, decorative Sparkles icons
- labels like "1. Sheet Lead", "1-Click Cold Call", "(Kanban)", "Today's Alerts"
- invented fallback values ("Local AC repair", "Local Top-3 Firm", "Manchester", "Owner / Director" shown as if real)

Use:
- `@/components/ui`: PageHeader, Panel, StatStrip, Button, buttonClass, inputClass,
  Status, Segmented, Progress, EmptyState, Toast, money
- Type: text-xs (12) meta, text-sm (13) body, text-base (15) section titles,
  text-xl page titles (PageHeader does it), text-3xl key figures. Sentence case.
- Numbers: add `tabular` class. Right-align numeric table columns.
- Radius: rounded-md (controls), rounded-lg (panels). Borders `border-line`. No shadows
  except drawers/popovers (`shadow-pop`).
- Tables: header row text-xs text-muted font-medium, rows h-12, divide-y divide-line, hover:bg-subtle/60.
- Spacing: page sections `space-y-6`; panel padding p-5 (Panel does it).
- Colour: tokens only (canvas, surface, subtle, line, line-strong, ink, muted, faint,
  accent, ok, warn, danger). No hex literals except DB-driven category colours.
- Buttons: one primary per view region.
- Keep all existing behaviour, aria-labels, keyboard handling.

## Shared data contract
- `LeadRecord.nextActionAt?: string | null` (ISO) and `isCallbackDue(lead)` in `@/lib/leads`.
- A client is UPSELL_READY when day >= 60 and the AI Receptionist is not active (bootstrap derives it).
- Sheet-synced leads carry a placeholder price, so never present SHEET_LEAD / ATTEMPTING
  value as money. Show counts for early stages; money from CALL_BOOKED onward.

## Daily-workflow fixes
1. Lead drawer shows the real Activity history (today it is local state plus an invented note).
2. Call outcomes: No answer, Gatekeeper, Callback (with date), Booked, Not interested.
   Stored in Activity.outcome; callback date in Deal.nextActionDate.
3. "Due" queue on Leads; after logging an outcome the drawer moves to the next lead.
4. Day-60 upsell actually triggers.
