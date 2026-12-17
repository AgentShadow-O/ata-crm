/**
 * Works out where things live on a lead tab by reading its header row, so the same code handles
 * any lead sheet (HVAC list, interior designers, ...) instead of hard-coded column letters.
 * Pure helpers: safe to import from both server and client code.
 */

/** Tabs that hold an index or notes, never leads. */
const NON_LEAD_TABS = new Set(["list", "cities"]);

export const isLeadTab = (name: string) => !NON_LEAD_TABS.has(name.trim().toLowerCase());

export interface SheetCols {
  name: number;
  phone: number;
  website: number;
  owner: number;
  area: number;
  competitor: number;
  keyword: number;
  /** Where the call outcome is written back. -1 when the tab has no such column yet. */
  status: number;
  callDate: number;
}

export interface SheetLayout {
  /** 1-based sheet row of the headers. Lead rows are everything below it. */
  headerRow: number;
  cols: SheetCols;
  /** Number of columns in use, i.e. the first free column index. */
  width: number;
}

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");

function find(headers: string[], re: RegExp, last = false): number {
  let hit = -1;
  for (let i = 0; i < headers.length; i++) {
    if (re.test(headers[i])) {
      hit = i;
      if (!last) break;
    }
  }
  return hit;
}

/**
 * Looks at the first three rows for a header row with a name column and a phone column.
 * Returns null for tabs that are not lead lists (an index tab, or raw scraper output).
 */
export function detectLayout(rows: string[][]): SheetLayout | null {
  for (let r = 0; r < Math.min(rows.length, 3); r++) {
    const h = (rows[r] ?? []).map(norm);
    const name = find(h, /^(business name|company( name)?|name)$/);
    const phone = find(h, /^(phone|mobile|tel)/);
    if (name < 0 || phone < 0) continue;
    let width = h.length;
    while (width > 0 && !h[width - 1]) width--;
    return {
      headerRow: r + 1,
      width,
      cols: {
        name,
        phone,
        website: find(h, /^(website|web|url)\b/),
        owner: find(h, /^(owner|director|contact name)/),
        area: find(h, /^(area|city|location)$/),
        competitor: find(h, /^competitor name/),
        keyword: find(h, /^keyword/),
        // A sheet can have two "Status" columns (a colour code, then the call status). The last one is ours.
        status: find(h, /^((call )?status|outcome)$/, true),
        callDate: find(h, /^(call date|next call( date)?)$/, true),
      },
    };
  }
  return null;
}

/** True when a lead belongs to the sheet in use. Leads from other sheets are kept but hidden. */
export function inActiveSheet(sheetSourceId: string | null | undefined, activeSheetId: string | null): boolean {
  return !activeSheetId || !sheetSourceId || sheetSourceId === activeSheetId;
}

/** 0 -> A, 25 -> Z, 26 -> AA */
export function colLetter(index: number): string {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
