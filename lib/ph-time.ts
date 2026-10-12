/**
 * Philippines Timezone Utility (Asia/Manila, UTC+8)
 * Use these helpers everywhere instead of raw new Date() + setHours()
 *
 * All helpers produce correct UTC-based Date objects anchored to PH time
 * regardless of the server/browser's local timezone.
 */

const TZ = "Asia/Manila"
const PH_OFFSET_MS = 8 * 60 * 60 * 1000 // UTC+8, Manila never observes DST

/** Return YYYY-MM-DD string in PH time for a given Date (defaults to now). */
export function toPHDateString(date: Date = new Date()): string {
  return date.toLocaleDateString("en-CA", { timeZone: TZ })
}

/** Current date/time in PH time */
export function nowPH(): Date {
  return new Date(Date.now() + PH_OFFSET_MS)
}

/**
 * Returns { year, month (1-12), day } in PH time for a given Date (defaults to now).
 * Use instead of getFullYear/getMonth/getDate which use local server/browser timezone.
 */
export function nowPHParts(date: Date = new Date()): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date)
  return {
    year:  Number(parts.find(p => p.type === "year")!.value),
    month: Number(parts.find(p => p.type === "month")!.value),
    day:   Number(parts.find(p => p.type === "day")!.value),
  }
}

/** Start of today in PH time (00:00:00.000 PHT) as a proper UTC Date */
export function todayStartPH(): Date {
  const phDateStr = toPHDateString() // YYYY-MM-DD in PH time
  return new Date(`${phDateStr}T00:00:00+08:00`)
}

/** End of today in PH time (23:59:59.999 PHT) as a proper UTC Date */
export function todayEndPH(): Date {
  const phDateStr = toPHDateString() // YYYY-MM-DD in PH time
  return new Date(`${phDateStr}T23:59:59.999+08:00`)
}

/**
 * Given a YYYY-MM-DD string or Date, return start-of-day in PH time as UTC.
 * Use for "from" params coming from the date range picker.
 */
export function startOfDayPH(date: Date | string): Date {
  // If already a YYYY-MM-DD string, use directly; otherwise convert to PH date string
  const phStr = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date
    : new Date(date).toLocaleDateString("en-CA", { timeZone: TZ })
  return new Date(`${phStr}T00:00:00+08:00`)
}

/**
 * Given a YYYY-MM-DD string or Date, return end-of-day in PH time as UTC.
 * Use for "to" params coming from the date range picker.
 */
export function endOfDayPH(date: Date | string): Date {
  const phStr = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date
    : new Date(date).toLocaleDateString("en-CA", { timeZone: TZ })
  return new Date(`${phStr}T23:59:59.999+08:00`)
}

/**
 * Format a date for display in PH time.
 */
export function formatPH(date: Date | string, opts?: Intl.DateTimeFormatOptions): string {
  return new Date(date).toLocaleString("en-PH", { timeZone: TZ, ...opts })
}

  const phDateStr = toPHDateString() // YYYY-MM-DD in PH time
  return new Date(`${phDateStr}T00:00:00+08:00`)
}

/** End of today in PH time (23:59:59.999 PHT) as a proper UTC Date */
export function todayEndPH(): Date {
  const phDateStr = toPHDateString() // YYYY-MM-DD in PH time
  return new Date(`${phDateStr}T23:59:59.999+08:00`)
}

/**
 * Given a YYYY-MM-DD string or Date, return start-of-day in PH time as UTC.
 * Use for "from" params coming from the date range picker.
 */
export function startOfDayPH(date: Date | string): Date {
  // If already a YYYY-MM-DD string, use directly; otherwise convert to PH date string
  const phStr = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date
    : new Date(date).toLocaleDateString("en-CA", { timeZone: TZ })
  return new Date(`${phStr}T00:00:00+08:00`)
}

/**
 * Given a YYYY-MM-DD string or Date, return end-of-day in PH time as UTC.
 * Use for "to" params coming from the date range picker.
 */
export function endOfDayPH(date: Date | string): Date {
  const phStr = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date
    : new Date(date).toLocaleDateString("en-CA", { timeZone: TZ })
  return new Date(`${phStr}T23:59:59.999+08:00`)
}

/**
 * Format a date for display in PH time.
 */
export function formatPH(date: Date | string, opts?: Intl.DateTimeFormatOptions): string {
  return new Date(date).toLocaleString("en-PH", { timeZone: TZ, ...opts })
}
