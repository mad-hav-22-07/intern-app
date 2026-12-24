const format = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })

/** The date in India. Lambda runs in UTC, where the day changes at 5:30 am IST. */
export function indiaDay(at: Date = new Date()): string {
  return format.format(at)
}
