import type { Activity } from '@shared/contracts/me'
import { bestStreak, currentStreak, shiftDay } from '@shared/streak'

const indiaDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })

/** Today in India, for display. The server decides which day an activity is saved on. */
export function todayKey(): string {
  return indiaDate.format(new Date())
}

export type StreakStats = {
  current: number
  best: number
  todayCount: number
  /** Days with any activity, all time. */
  activeDays: number
  totalLogged: number
}

/** A day counts once anything is logged on it. The daily goal never breaks a streak. */
export function streakStats(activity: Activity, today: string): StreakStats {
  const active = Object.keys(activity).filter((day) => activity[day] > 0)
  return {
    current: currentStreak(active, today),
    best: bestStreak(active),
    todayCount: activity[today] ?? 0,
    activeDays: active.length,
    totalLogged: active.reduce((sum, day) => sum + activity[day], 0),
  }
}

export type HeatCell = { key: string; date: Date; count: number; future: boolean }

function cell(activity: Activity, key: string, today: string): HeatCell {
  // No `Z`, so the date prints as this day in whatever timezone the laptop is set to.
  return { key, date: new Date(`${key}T00:00:00`), count: activity[key] ?? 0, future: key > today }
}

/** The last `days` days, oldest first. */
export function heatmap(activity: Activity, days: number): HeatCell[] {
  const today = todayKey()
  return Array.from({ length: days }, (_, i) => cell(activity, shiftDay(today, i - days + 1), today))
}

/** Whole weeks, Monday first, ending with this one. */
export function heatmapWeeks(activity: Activity, weeks: number): HeatCell[][] {
  const today = todayKey()
  const sinceMonday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7
  const first = shiftDay(today, -sinceMonday - (weeks - 1) * 7)
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => cell(activity, shiftDay(first, w * 7 + d), today)),
  )
}

/** 0-3, the four shades the heatmap paints. */
export function intensity(count: number, goal: number): 0 | 1 | 2 | 3 {
  if (count <= 0) return 0
  if (count >= goal) return 3
  if (count >= Math.ceil(goal / 2)) return 2
  return 1
}
