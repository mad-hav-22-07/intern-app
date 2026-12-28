import { useMemo, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { Activity } from '@shared/contracts/me'
import { Button } from '@/components/ui/Button'
import { Progress } from '@/components/ui/Progress'
import { useApp } from '@/context/AppContext'
import { cn } from '@/lib/cn'
import { heatmapWeeks, intensity } from '@/lib/streak'

const MAX_GOAL = 20
const SHADES = ['bg-surface-2 ring-1 ring-inset ring-line', 'bg-mark/30', 'bg-mark/60', 'bg-mark']

const shortDate = (date: Date) => date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

/** Shaded by the viewer's own goal, so a friend's days compare with theirs. */
export function ActivityWall({ activity, weeksShown }: { activity: Activity; weeksShown: number }) {
  const { dailyGoal } = useApp()
  const weeks = useMemo(() => heatmapWeeks(activity, weeksShown), [activity, weeksShown])

  return (
    <div className="max-lg:max-w-md">
      <div className="flex gap-1">
        {weeks.map((week) => (
          <div key={week[0].key} className="flex flex-1 flex-col gap-1">
            {week.map((cell) => (
              <span
                key={cell.key}
                title={`${shortDate(cell.date)}: ${cell.count || 'nothing'} done`}
                className={cn(
                  'aspect-square rounded-[3px]',
                  cell.future ? 'invisible' : SHADES[intensity(cell.count, dailyGoal)],
                )}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-2xs text-muted">
        <span>{shortDate(weeks[0][0].date)}</span>
        <span>Today</span>
      </div>
    </div>
  )
}

export function StreakPanel() {
  const { activity, streak, dailyGoal, setDailyGoal, logActivity } = useApp()
  const [logged, setLogged] = useState(false)

  const isAtEnd = (by: number) => (by < 0 ? dailyGoal <= 1 : dailyGoal >= MAX_GOAL)
  const step = (by: number, label: string, Icon: typeof Plus) => (
    <button
      type="button"
      onClick={() => !isAtEnd(by) && setDailyGoal(dailyGoal + by)}
      // Not `disabled`, which would drop the focus.
      aria-disabled={isAtEnd(by)}
      aria-label={label}
      className="grid size-7 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-ink aria-disabled:opacity-40"
    >
      <Icon className="size-3.5" />
    </button>
  )

  return (
    <div className="grid gap-x-14 max-lg:grid-cols-1 max-lg:gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div>
        <p className="text-2xl font-semibold tabular-nums">
          {streak.current} <span className="text-base font-medium">day streak</span>
        </p>
        <p className="mt-0.5 text-xs text-muted">
          Best {streak.best}. Active on {streak.activeDays} {streak.activeDays === 1 ? 'day' : 'days'} so far.
        </p>

        <div className="mt-6 flex items-center justify-between text-sm">
          <span className="tabular-nums">
            {streak.todayCount} of {dailyGoal} done today
          </span>
          <span className="flex items-center gap-0.5 text-muted">
            Daily goal {step(-1, 'Lower daily goal', Minus)}
            <span aria-live="polite" className="w-5 text-center tabular-nums text-ink">{dailyGoal}</span>
            {step(1, 'Raise daily goal', Plus)}
          </span>
        </div>
        <Progress className="mt-1.5" value={(streak.todayCount / dailyGoal) * 100} />

        <div className="mt-6 flex items-center justify-between gap-6">
          <p className="text-sm text-muted">Studied outside this site? Log it once a day to keep your streak.</p>
          <Button
            size="sm"
            aria-disabled={logged}
            className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
            onClick={async () => !logged && setLogged(await logActivity('manual'))}
          >
            {logged ? 'Logged' : 'Log study'}
          </Button>
        </div>
      </div>
      <ActivityWall activity={activity} weeksShown={14} />
    </div>
  )
}
