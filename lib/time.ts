// The shop runs on India Standard Time. IST is a fixed UTC+05:30 with no daylight saving,
// so converting between an IST wall-clock time and a UTC instant is a constant offset.
export const SHOP_TIME_ZONE = 'Asia/Kolkata'
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000

export type IstDate = { year: number; month: number; day: number } // month is 1-12

/** The calendar date in IST at the given instant. */
export function istDateOf(instant: Date): IstDate {
  const shifted = new Date(instant.getTime() + IST_OFFSET_MS)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  }
}

/**
 * The UTC instant of an IST wall-clock time. `dayOffset` is added to the date first,
 * and Date.UTC rolls over month and year ends.
 */
export function istWallTimeToUtc(date: IstDate, hour: number, minute: number, dayOffset = 0): Date {
  const asIfUtc = Date.UTC(date.year, date.month - 1, date.day + dayOffset, hour, minute)
  return new Date(asIfUtc - IST_OFFSET_MS)
}

// ---------------------------------------------------------------------------------------------------------------
// Display formatting. Every time a customer sees is shop time (IST), whatever the device's own time zone is.
// Pure (Intl only), so server components and client components format identically.

function formatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('en-US', { timeZone: SHOP_TIME_ZONE, ...options })
}

const WEEKDAY_SHORT = formatter({ weekday: 'short' })
const MONTH_SHORT = formatter({ month: 'short' })
const DAY_NUMBER = formatter({ day: 'numeric' })
const LONG_DATE = formatter({ weekday: 'long', month: 'long', day: 'numeric' })
const SHORT_DATE = formatter({ weekday: 'short', month: 'short', day: 'numeric' })
const TIME = formatter({ hour: 'numeric', minute: '2-digit' })

/**
 * ICU puts a narrow no-break space (U+202F) before AM/PM in newer versions and a plain space in older ones,
 * so Node and a browser can format the same instant differently (a hydration mismatch). Normalize to a
 * no-break space, which also keeps "11:30 AM" on one line.
 */
function normalizeMeridiem(text: string): string {
  return text.replace(/\s([AP]M)\b/g, ' $1')
}

type Instant = Date | string

function toDate(instant: Instant): Date {
  return typeof instant === 'string' ? new Date(instant) : instant
}

/** "11:30 AM" */
export function formatTime(instant: Instant): string {
  return normalizeMeridiem(TIME.format(toDate(instant)))
}

/** "Monday, December 7" */
export function formatLongDate(instant: Instant): string {
  return LONG_DATE.format(toDate(instant))
}

/** "Mon, Dec 7" */
export function formatShortDate(instant: Instant): string {
  return SHORT_DATE.format(toDate(instant))
}

/** "Mon, Dec 7 · 11:30 AM" */
export function formatShortDateTime(instant: Instant): string {
  return `${formatShortDate(instant)} · ${formatTime(instant)}`
}

/** The three lines of a date tile: { weekday: "Mon", day: "7", month: "Dec" }. */
export function formatDayTile(instant: Instant): { weekday: string; day: string; month: string } {
  const date = toDate(instant)
  return { weekday: WEEKDAY_SHORT.format(date), day: DAY_NUMBER.format(date), month: MONTH_SHORT.format(date) }
}

/** "10:00 – 10:30 AM IST", or "11:30 AM – 12:00 PM IST" when the range crosses noon. */
export function formatTimeRange(start: Instant, end: Instant): string {
  const from = formatTime(start)
  const to = formatTime(end)
  const fromMeridiem = from.slice(-2)
  const sameMeridiem = fromMeridiem === to.slice(-2)
  return `${sameMeridiem ? from.slice(0, -3) : from} – ${to} IST`
}

/** The IST calendar day of an instant as "YYYY-MM-DD": a stable key for grouping and for the URL. */
export function istDayKey(instant: Instant): string {
  const { year, month, day } = istDateOf(toDate(instant))
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Items grouped by IST day, in the order they arrive (callers pass them sorted by time). */
export function groupByIstDay<T extends { startsAt: Instant }>(items: readonly T[]): Array<{ key: string; items: T[] }> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = istDayKey(item.startsAt)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return [...groups].map(([key, groupItems]) => ({ key, items: groupItems }))
}

/** How far apart two instants' IST days are, in whole days (positive when `target` is later). */
export function istDayDifference(target: Instant, reference: Instant): number {
  const toUtcMidnight = (instant: Instant) => {
    const { year, month, day } = istDateOf(toDate(instant))
    return Date.UTC(year, month - 1, day)
  }
  return Math.round((toUtcMidnight(target) - toUtcMidnight(reference)) / 86_400_000)
}

/** "Same day", "Next day", "Day before", "2 days later"… relative to another slot. */
export function formatRelativeDay(target: Instant, reference: Instant): string {
  const difference = istDayDifference(target, reference)
  if (difference === 0) return 'Same day'
  if (difference === 1) return 'Next day'
  if (difference === -1) return 'Day before'
  return difference > 0 ? `${difference} days later` : `${-difference} days earlier`
}
