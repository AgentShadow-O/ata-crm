import { db } from "@/lib/supabase";
import { AppSettings, DEFAULT_SETTINGS, mergeSettings } from "@/lib/settings";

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
