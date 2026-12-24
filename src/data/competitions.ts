import type { Competition as Listing } from '@shared/contracts/competitions'

/** `projected` marks a contest LeetCode hasn't announced yet, dated from its usual schedule. */
export type Competition = Listing & { projected?: boolean }

const inIndia = (locale: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Kolkata', ...options })

const key = inIndia('en-CA', {})
const time = inIndia('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
const date = inIndia('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

/** The calendar day in India, `YYYY-MM-DD`. */
export const dayKey = (at: string | Date) => key.format(new Date(at))

/** "11:59 pm" */
export const istTime = (iso: string) => time.format(new Date(iso))

/** "Wed 30 Dec" */
export const istDate = (iso: string) => date.format(new Date(iso)).replace(',', '')

export function daysUntil(iso: string): number {
  return (Date.parse(dayKey(iso)) - Date.parse(dayKey(new Date()))) / 86_400_000
}

export function relativeLabel(iso: string): string {
  const days = daysUntil(iso)
  if (days <= 0) return 'Today'
  return days === 1 ? 'Tomorrow' : `in ${days} days`
}

const monthOf = (at: number, year?: 'numeric') =>
  new Date(at).toLocaleDateString('en-GB', { month: 'long', year, timeZone: 'UTC' })

/** The heading a date goes under in a long list: "This week", "Next week", "Later in January", "February 2027". */
export function weekLabel(iso: string, now = new Date()): string {
  const [day, today] = [Date.parse(dayKey(iso)), Date.parse(dayKey(now))]
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * 86_400_000
  const weeks = Math.floor((day - monday) / (7 * 86_400_000))
  if (weeks <= 0) return 'This week'
  if (weeks === 1) return 'Next week'
  // The start of that month may already be under one of the two headings above.
  const lastSunday = monday + 13 * 86_400_000
  return monthOf(day, 'numeric') === monthOf(lastSunday, 'numeric') ? `Later in ${monthOf(day)}` : monthOf(day, 'numeric')
}

/** The deadline, or the end of a contest that has a length. */
export const endsAt = (c: Competition) => Date.parse(c.startsAt) + (c.durationMins ?? 0) * 60_000
