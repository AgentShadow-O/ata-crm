import { db } from "@/lib/supabase";
import { AppSettings, DEFAULT_SETTINGS, mergeSettings } from "@/lib/settings";
import { extractSpreadsheetId } from "@/lib/google";

/** Never throws: before the settings migration is run (or if the database hiccups) the defaults apply. */
export async function loadSettings(): Promise<AppSettings> {
  try {
    const { data, error } = await db().from("Setting").select("key,value");
    if (error) return DEFAULT_SETTINGS;
    return mergeSettings(data);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/**
 * The id of the sheet selected in Settings. Leads that came from any other sheet stay in the database
 * (so they can be brought back by switching the sheet again) but are hidden everywhere in the app.
 * Returns null when no valid sheet is set, in which case nothing is hidden.
 */
export async function loadActiveSheetId(settings?: AppSettings): Promise<string | null> {
  const s = settings ?? (await loadSettings());
  const id = extractSpreadsheetId(s.sheetUrl || "");
  // Only a plain sheet id is ever used in a database filter.
  return /^[a-zA-Z0-9_-]{20,}$/.test(id) ? id : null;
}

/** PostgREST filter that keeps leads from the active sheet (and any lead with no recorded sheet). */
export const activeSheetFilter = (sheetId: string) => `sheetSourceId.is.null,sheetSourceId.eq.${sheetId}`;
