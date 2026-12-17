/** Shared (both founders) settings. Stored one row per key in the "Setting" table. */
export const DEFAULT_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1HsnASE1bKVwZrfCmTTUVTCsDqHRe1FdafHA1YFUdZOg/edit";

export interface AppSettings {
  sheetUrl: string;
  /** Cold calls the team aims to log per day. */
  dailyCallTarget: number;
  /** When a call ends with No answer / Gatekeeper, the next attempt is this many days away. */
  callbackDelayDays: number;
  bookingDurationMin: number;
  /** Pre-filled time in the booking form (UK time for UK numbers). */
  bookingTime: string;
  /** Daily Focus plans against this many hours. */
  dayCapacityHours: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  sheetUrl: DEFAULT_SHEET_URL,
  dailyCallTarget: 40,
  callbackDelayDays: 1,
  bookingDurationMin: 30,
  bookingTime: "10:00",
  dayCapacityHours: 8,
};

const num = (min: number, max: number) => (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : undefined;

const RULES: { [K in keyof AppSettings]: (v: unknown) => AppSettings[K] | undefined } = {
  sheetUrl: (v) => (typeof v === "string" && v.trim() ? v.trim() : undefined),
  dailyCallTarget: num(1, 500),
  callbackDelayDays: num(1, 30),
  bookingDurationMin: (v) => ([15, 30, 45, 60].includes(v as number) ? (v as number) : undefined),
  bookingTime: (v) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined),
  dayCapacityHours: num(1, 16),
};

/** Keeps only known keys with valid values, so a bad row can never break the app. */
export function sanitizeSettings(raw: Record<string, unknown>): Partial<AppSettings> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(RULES) as (keyof AppSettings)[]) {
    const ok = RULES[key](raw[key]);
    if (ok !== undefined) out[key] = ok;
  }
  return out as Partial<AppSettings>;
}

export function mergeSettings(rows: { key: string; value: unknown }[] | null | undefined): AppSettings {
  const stored: Record<string, unknown> = {};
  for (const r of rows ?? []) stored[r.key] = r.value;
  return { ...DEFAULT_SETTINGS, ...sanitizeSettings(stored) };
}
