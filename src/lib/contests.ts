import type { Competition } from '@/data/competitions'

const CACHE_TTL_MS = 15 * 60_000
const TIMEOUT_MS = 8_000

type FeedId = 'codeforces' | 'leetcode'

export type FeedResult = {
  id: FeedId
  label: string
  items: Competition[]
  /** `computed` means the feed was down and the dates come from LeetCode's usual schedule. */
  status: 'live' | 'computed' | 'error'
  error?: string
}

const cacheKey = (id: FeedId) => `ipd.contests.${id}.v2`

function readCache(id: FeedId): Competition[] | null {
  try {
    const raw = sessionStorage.getItem(cacheKey(id))
    if (!raw) return null
    const { at, items } = JSON.parse(raw) as { at: number; items: Competition[] }
    return Date.now() - at > CACHE_TTL_MS ? null : items
  } catch {
    return null
  }
}

function writeCache(id: FeedId, items: Competition[]) {
  try {
    sessionStorage.setItem(cacheKey(id), JSON.stringify({ at: Date.now(), items }))
  } catch {
    // Storage is full or blocked, so the next visit fetches again.
  }
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return (await res.json()) as T
}

const contest = (
  site: 'Codeforces' | 'LeetCode',
  c: Pick<Competition, 'id' | 'title' | 'startsAt' | 'durationMins' | 'url' | 'roles' | 'projected'>,
): Competition => ({
  ...c,
  org: site,
  source: site,
  timeLabel: 'Contest starts',
  prize: null,
  team: 'Individual',
  tag: 'Contest',
})

type CfContest = {
  id: number
  name: string
  phase: string
  durationSeconds: number
  startTimeSeconds?: number
}

async function fetchCodeforces(): Promise<FeedResult> {
  const feed = { id: 'codeforces', label: 'Codeforces' } as const
  const cached = readCache('codeforces')
  if (cached) return { ...feed, items: cached, status: 'live' }

  try {
    const data = await getJson<{ status: string; result: CfContest[] }>(
      'https://codeforces.com/api/contest.list?gym=false',
    )
    if (data.status !== 'OK') throw new Error('Codeforces returned an error')

    const items = data.result
      .filter((c) => c.phase === 'BEFORE' && c.startTimeSeconds !== undefined)
      .map((c) =>
        contest('Codeforces', {
          id: `cf-${c.id}`,
          title: c.name,
          roles: /div\.?\s*1/i.test(c.name) ? ['sde', 'quant'] : ['sde'],
          startsAt: new Date(c.startTimeSeconds! * 1000).toISOString(),
          durationMins: Math.round(c.durationSeconds / 60),
          url: `https://codeforces.com/contests/${c.id}`,
        }),
      )
    writeCache('codeforces', items)
    return { ...feed, items, status: 'live' }
  } catch (e) {
    return { ...feed, items: [], status: 'error', error: (e as Error).message }
  }
}

const LC_URL = 'https://leetcode.com/contest/'
// Two real contests to count from: Sunday 8:00 am IST and Saturday 8:00 pm IST.
const LC_WEEKLY = { name: 'Weekly', number: 518, at: Date.UTC(2026, 8, 6, 2, 30), everyDays: 7, show: 4 }
const LC_BIWEEKLY = { name: 'Biweekly', number: 191, at: Date.UTC(2026, 8, 12, 14, 30), everyDays: 14, show: 2 }

function leetcodeSchedule(): Competition[] {
  return [LC_WEEKLY, LC_BIWEEKLY].flatMap((series) => {
    const step = series.everyDays * 86_400_000
    const next = Math.ceil((Date.now() - series.at) / step)
    return Array.from({ length: series.show }, (_, i) =>
      contest('LeetCode', {
        id: `lc-${series.name.toLowerCase()}-contest-${series.number + next + i}`,
        title: `LeetCode ${series.name} Contest ${series.number + next + i}`,
        roles: ['sde'],
        startsAt: new Date(series.at + (next + i) * step).toISOString(),
        durationMins: 90,
        url: LC_URL,
        projected: true,
      }),
    )
  })
}

type LcResponse = {
  data?: { topTwoContests?: { title: string; startTime: number; duration: number }[] }
}

/** LeetCode has no public API. This mirror returns the two contests it has announced. */
async function fetchLeetCode(): Promise<FeedResult> {
  const feed = { id: 'leetcode', label: 'LeetCode' } as const
  const cached = readCache('leetcode')
  if (cached) return { ...feed, items: cached, status: 'live' }

  try {
    const { data } = await getJson<LcResponse>('https://competeapi.vercel.app/contests/leetcode/')
    if (!data?.topTwoContests?.length) throw new Error('The LeetCode feed was empty')

    const announced = data.topTwoContests.map((c) =>
      contest('LeetCode', {
        id: `lc-${c.title.toLowerCase().replace(/\s+/g, '-')}`,
        title: `LeetCode ${c.title}`,
        roles: ['sde'],
        startsAt: new Date(c.startTime * 1000).toISOString(),
        durationMins: Math.round(c.duration / 60),
        url: LC_URL,
      }),
    )
    const known = new Set(announced.map((c) => c.id))
    const items = [...announced, ...leetcodeSchedule().filter((c) => !known.has(c.id))]
    writeCache('leetcode', items)
    return { ...feed, items, status: 'live' }
  } catch (e) {
    return { ...feed, items: leetcodeSchedule(), status: 'computed', error: (e as Error).message }
  }
}

export function fetchAllFeeds(): Promise<FeedResult[]> {
  return Promise.all([fetchCodeforces(), fetchLeetCode()])
}

export function clearContestCache() {
  try {
    sessionStorage.removeItem(cacheKey('codeforces'))
    sessionStorage.removeItem(cacheKey('leetcode'))
  } catch {
    // Storage is blocked, so there was nothing cached.
  }
}
