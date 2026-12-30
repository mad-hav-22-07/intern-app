/**
 * The only cross-page state in the app.
 *
 * Authentication and profile persistence are backed by the FastAPI service (`b_end/`):
 * - Students register and sign in with `@smail.iitm.ac.in` + password in Neon PostgreSQL.
 * - Admins sign in with the hardcoded `admin` / `admin123` account to unlock `/admin`.
 * - Profile edits (`PATCH /api/profile`) and exam submissions persist in Neon PostgreSQL.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { DEFAULT_PROFILE, type Profile } from '@/data/user'
import * as auth from '@/lib/auth'
import { updateProfile } from '@/lib/examsApi'
import { setIdentityKey } from '@/lib/identity'
import { ROLE_MAP, type RoleId } from '@/data/roles'
import {
  seedActivity,
  streakStats,
  todayKey,
  type Activity,
  type StreakStats,
} from '@/lib/streak'

const PROFILE_KEY = 'ipd.profile.v1'
const DONE_KEY = 'ipd.done.v1'
const CAL_KEY = 'ipd.calendar.v1'
const ACTIVITY_KEY = 'ipd.activity.v1'
const GOAL_KEY = 'ipd.goal.v1'
const DAILY_KEY = 'ipd.daily.v1'

/** Hardcoded admin credentials for the Admin login tab. */
export const DEMO_USER = 'admin'
export const DEMO_PASS = 'admin123'

export const hasRealAuth = auth.isAuthEnabled

/** What can put a day on the streak. Used as the label in the activity log. */
export type ActivityKind =
  | 'resource'
  | 'competition'
  | 'forum'
  | 'mock-interview'
  | 'mock-exam'
  | 'daily'
  | 'manual'

type AuthActionResult = { ok: boolean; error?: string }

type Ctx = {
  signedIn: boolean
  /** Resolves once the session has been restored, so pages never flash the login screen. */
  authLoading: boolean
  /** Gates the admin portal. True only when signed in as the admin account. */
  isAdmin: boolean
  signInStudent: (email: string, password: string) => Promise<AuthActionResult>
  signUpStudent: (input: { email: string; password: string; name: string }) => Promise<AuthActionResult>
  signInAdmin: (username: string, password: string) => Promise<AuthActionResult>
  signOut: () => void

  profile: Profile
  setProfile: (p: Profile) => void
  saveProfile: (next: Profile) => Promise<AuthActionResult>
  toggleRole: (r: RoleId) => void

  /** resource ids the user has ticked off */
  done: string[]
  toggleDone: (id: string) => void
  setManyDone: (ids: string[], value: boolean) => void

  /** competition ids the user has committed to; the only things on the calendar */
  registered: string[]
  toggleRegistered: (id: string) => void

  /** `role:dayNumber` keys for daily challenges already solved */
  solvedDaily: string[]
  markDailySolved: (key: string) => void

  /** { 'YYYY-MM-DD': things done that day } */
  activity: Activity
  logActivity: (kind: ActivityKind, amount?: number) => void
  streak: StreakStats
  dailyGoal: number
  setDailyGoal: (n: number) => void
}

const AppCtx = createContext<Ctx | null>(null)

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function validRoles(raw?: string[]): RoleId[] | undefined {
  if (!Array.isArray(raw)) return undefined
  return raw.filter((r): r is RoleId => r in ROLE_MAP)
}

function applyAuthUserToProfile(prev: Profile, user: auth.AuthUser): Profile {
  const roles = validRoles(user.targetRoles)
  return {
    ...prev,
    name: user.name || prev.name,
    email: user.email,
    rollNo: user.rollNo,
    branch: user.branch || prev.branch,
    year: user.year || prev.year,
    cgpa: user.cgpa ?? prev.cgpa,
    targetRoles: roles ?? prev.targetRoles,
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(false)
  const [authLoading, setAuthLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [profile, setProfileState] = useState<Profile>(() => read(PROFILE_KEY, DEFAULT_PROFILE))
  const [done, setDone] = useState<string[]>(() => read(DONE_KEY, ['r-blind75', 'r-os', 'x-guide']))
  const [registered, setRegistered] = useState<string[]>(() => read(CAL_KEY, ['c2', 'c4']))
  const [activity, setActivity] = useState<Activity>(() => read(ACTIVITY_KEY, seedActivity()))
  const [dailyGoal, setDailyGoalState] = useState<number>(() => read(GOAL_KEY, 3))
  const [solvedDaily, setSolvedDaily] = useState<string[]>(() => read(DAILY_KEY, []))

  useEffect(() => {
    const adopt = (user: auth.AuthUser | null) => {
      setIdentityKey(user?.id ?? null)
      setSignedIn(Boolean(user))
      setIsAdmin(Boolean(user?.isAdmin))
      if (user) {
        setProfileState((prev) => applyAuthUserToProfile(prev, user))
      }
      setAuthLoading(false)
    }

    void auth.currentUser().then(adopt)
    return auth.onAuthChange(adopt)
  }, [])

  useEffect(() => localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)), [profile])
  useEffect(() => localStorage.setItem(DONE_KEY, JSON.stringify(done)), [done])
  useEffect(() => localStorage.setItem(CAL_KEY, JSON.stringify(registered)), [registered])
  useEffect(() => localStorage.setItem(ACTIVITY_KEY, JSON.stringify(activity)), [activity])
  useEffect(() => localStorage.setItem(GOAL_KEY, JSON.stringify(dailyGoal)), [dailyGoal])
  useEffect(() => localStorage.setItem(DAILY_KEY, JSON.stringify(solvedDaily)), [solvedDaily])

  const signInStudent = useCallback(async (email: string, password: string) => {
    return auth.signInStudent(email, password)
  }, [])

  const signUpStudent = useCallback(
    async (input: { email: string; password: string; name: string }) => {
      return auth.signUpStudent(input)
    },
    [],
  )

  const signInAdmin = useCallback(async (username: string, password: string) => {
    return auth.signInAdmin(username, password)
  }, [])

  const saveProfile = useCallback(async (next: Profile): Promise<AuthActionResult> => {
    const res = await updateProfile({
      name: next.name,
      rollNo: next.rollNo,
      branch: next.branch,
      year: next.year,
      cgpa: next.cgpa,
      targetRoles: next.targetRoles,
    })
    if (!res.ok) return { ok: false, error: res.error }
    setProfileState((prev) => applyAuthUserToProfile({ ...prev, ...next }, res.user))
    return { ok: true }
  }, [])

  const toggleRole = useCallback(
    (r: RoleId) => {
      const nextRoles = profile.targetRoles.includes(r)
        ? profile.targetRoles.filter((x) => x !== r)
        : [...profile.targetRoles, r]
      setProfileState((prev) => ({ ...prev, targetRoles: nextRoles }))
      if (signedIn) {
        void updateProfile({ targetRoles: nextRoles })
      }
    },
    [profile.targetRoles, signedIn],
  )

  const logActivity = useCallback((_kind: ActivityKind, amount = 1) => {
    setActivity((prev) => {
      const key = todayKey()
      const next = Math.max(0, (prev[key] ?? 0) + amount)
      return { ...prev, [key]: next }
    })
  }, [])

  const streak = useMemo(() => streakStats(activity), [activity])

  const value = useMemo<Ctx>(
    () => ({
      signedIn,
      authLoading,
      isAdmin,
      signInStudent,
      signUpStudent,
      signInAdmin,
      signOut: () => {
        void auth.signOut()
      },
      profile,
      setProfile: setProfileState,
      saveProfile,
      toggleRole,
      done,
      toggleDone: (id) => {
        const had = done.includes(id)
        logActivity('resource', had ? -1 : 1)
        setDone((prev) => (had ? prev.filter((x) => x !== id) : [...prev, id]))
      },
      setManyDone: (ids, value) => {
        setDone((prev) => {
          if (!value) return prev.filter((x) => !ids.includes(x))
          const set = new Set(prev)
          for (const id of ids) set.add(id)
          return [...set]
        })
      },
      registered,
      toggleRegistered: (id) => {
        const had = registered.includes(id)
        if (!had) logActivity('competition')
        setRegistered((prev) => (had ? prev.filter((x) => x !== id) : [...prev, id]))
      },
      solvedDaily,
      markDailySolved: (key) => {
        if (solvedDaily.includes(key)) return
        logActivity('daily')
        setSolvedDaily((prev) => [...prev, key])
      },
      activity,
      logActivity,
      streak,
      dailyGoal,
      setDailyGoal: setDailyGoalState,
    }),
    [
      signedIn,
      authLoading,
      isAdmin,
      signInStudent,
      signUpStudent,
      signInAdmin,
      saveProfile,
      toggleRole,
      profile,
      done,
      registered,
      solvedDaily,
      activity,
      logActivity,
      streak,
      dailyGoal,
    ],
  )

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>
}

export function useApp() {
  const ctx = useContext(AppCtx)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
