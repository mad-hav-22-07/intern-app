const DAY_MS = 86_400_000

/** Moves a `YYYY-MM-DD` day by whole days. */
export function shiftDay(day: string, by: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + by * DAY_MS).toISOString().slice(0, 10)
}

/** Days in a row up to today. An empty today doesn't break it, since the day isn't over. */
export function currentStreak(activeDays: Iterable<string>, today: string): number {
  const active = new Set(activeDays)
  let day = active.has(today) ? today : shiftDay(today, -1)
  let length = 0
  while (active.has(day)) {
    length++
    day = shiftDay(day, -1)
  }
  return length
}

export function bestStreak(activeDays: Iterable<string>): number {
  const active = new Set(activeDays)
  let best = 0
  for (const day of active) {
    if (active.has(shiftDay(day, -1))) continue
    let length = 1
    while (active.has(shiftDay(day, length))) length++
    best = Math.max(best, length)
  }
  return best
}
