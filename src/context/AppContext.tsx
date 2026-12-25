import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import type { RoleId } from '@shared/contracts/common'
import type {
  Activity,
  ActivityKind,
  ItemKind,
  Me,
  Profile,
  ProfileUpdate,
  TodayCount,
} from '@shared/contracts/me'
import { AccountFailed, AccountLoading, SaveFailed, WaitingNote } from '@/components/account/AccountStatus'
import { ImportOffer } from '@/components/account/ImportOffer'
import { createAccount, type Account, type Change } from '@/lib/account'
import { api, ApiError } from '@/lib/api'
import * as auth from '@/lib/auth'
import { doneKind, type BrowserProgress } from '@/lib/browserProgress'
import { streakStats, todayKey, type StreakStats } from '@/lib/streak'

type Ctx = {
  signedIn: boolean
  isAdmin: boolean
  signIn: (id: string, password: string) => Promise<auth.AuthResult>
  signOut: () => void

  profile: Profile
  /** Rejects with the server's message, so the form can show it on the field. */
  setProfile: (changes: ProfileUpdate) => Promise<void>
  toggleRole: (r: RoleId) => void

  /** Ids of everything ticked off: study material and solved problems. */
  done: string[]
  toggleDone: (id: string) => void
  /** Ticks or clears a batch, such as a chapter. This records old work, so it adds nothing to today. */
  setManyDone: (ids: string[], value: boolean) => void

  /** Ids of competitions on the student's calendar. */
  registered: string[]
  toggleRegistered: (id: string) => void

  /** Daily challenges solved, as `solveKey` from `lib/daily.ts` writes them. */
  solvedDaily: string[]
  markDailySolved: (key: string) => void

  /** Things done per day, `{ 'YYYY-MM-DD': count }`. */
  activity: Activity
  /** Resolves to false if it couldn't be saved. */
  logActivity: (kind: ActivityKind) => Promise<boolean>
  streak: StreakStats
  dailyGoal: number
  setDailyGoal: (n: number) => void
}

const AppCtx = createContext<Ctx | null>(null)

/** What `useApp()` returns while signed out, when only the login pages are on screen. */
const NOBODY: Me = {
  profile: {
    id: '',
    email: '',
    rollNo: '',
    name: '',
    branch: '',
    year: '',
    cgpa: '',
    targetRoles: [],
    isAdmin: false,
  },
  items: { resource: [], competition: [], daily: [], problem: [] },
  activity: {},
  dailyGoal: 3,
  today: todayKey(),
}

const unchanged = (me: Me) => me

const withItems = (me: Me, kind: ItemKind, ids: string[], done: boolean): Me => {
  const others = me.items[kind].filter((id) => !ids.includes(id))
  return { ...me, items: { ...me.items, [kind]: done ? [...others, ...ids] : others } }
}

const withToday = (me: Me, { today, count }: TodayCount): Me => ({
  ...me,
  today,
  activity: { ...me.activity, [today]: count },
})

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Everything a page can change. Stays the same object while one student is signed in. */
function createActions(account: Account | null, signOut: () => void, showError: (message: string) => void) {
  const get = () => account?.get() ?? NOBODY

  const signOutIfExpired = (error: unknown) => {
    if (error instanceof ApiError && error.status === 401) signOut()
    throw error
  }

  const save = async <T,>(change: Change, send: () => Promise<T>, settle: (me: Me, reply: T) => Me) =>
    account?.save(change, send, settle).catch(signOutIfExpired)

  /** For changes with no form of their own to show an error in. Resolves to whether it saved. */
  const saveOrNotify = <T,>(change: Change, send: () => Promise<T>, settle: (me: Me, reply: T) => Me) =>
    save(change, send, settle).then(
      () => true,
      (error) => {
        // Stopped by signing out, so only the next student would read it.
        if (!(error instanceof ApiError && error.code === 'stopped')) showError(messageOf(error))
        return false
      },
    )

  const putItems = (kind: ItemKind, ids: string[], done: boolean, log: boolean) =>
    api.put<TodayCount>('/me/items', { kind, ids, done, log })

  function setItems(kind: ItemKind, ids: string[], done: boolean, log: boolean) {
    const saved = new Set(get().items[kind])
    const changed = ids.filter((id) => saved.has(id) !== done)
    if (!changed.length) return
    void saveOrNotify(
      (me) => {
        const next = withItems(me, kind, changed, done)
        // When clearing, only the server knows whether the item had counted today.
        if (!done || !log) return next
        return withToday(next, { today: me.today, count: (me.activity[me.today] ?? 0) + changed.length })
      },
      () => putItems(kind, changed, done, log),
      withToday,
    )
  }

  const toggleItem = (kind: ItemKind, id: string, log: boolean) =>
    setItems(kind, [id], !get().items[kind].includes(id), log)

  return {
    toggleDone: (id: string) => toggleItem(doneKind(id), id, true),
    toggleRegistered: (id: string) => toggleItem('competition', id, false),

    setManyDone(ids: string[], value: boolean) {
      for (const kind of ['resource', 'problem'] as const) {
        setItems(kind, ids.filter((id) => doneKind(id) === kind), value, false)
      }
    },

    // Shown only once saved: the Daily page marks a set from an effect, and undoing it there would
    // make the page try again forever.
    markDailySolved(key: string) {
      if (get().items.daily.includes(key)) return
      void saveOrNotify(
        unchanged,
        () => putItems('daily', [key], true, true),
        (me, reply) => withToday(withItems(me, 'daily', [key], true), reply),
      )
    },

    logActivity: (kind: ActivityKind) =>
      saveOrNotify(unchanged, () => api.post<TodayCount>('/me/activity', { kind }), withToday),

    setDailyGoal: (dailyGoal: number) =>
      void saveOrNotify((me) => ({ ...me, dailyGoal }), () => api.patch('/me/settings', { dailyGoal }), unchanged),

    toggleRole(role: RoleId) {
      const current = get().profile.targetRoles
      const targetRoles = current.includes(role) ? current.filter((r) => r !== role) : [...current, role]
      void saveOrNotify(
        (me) => ({ ...me, profile: { ...me.profile, targetRoles } }),
        () => api.patch<Profile>('/me/profile', { targetRoles }),
        (me, profile) => ({ ...me, profile }),
      )
    },

    setProfile: (changes: ProfileUpdate) =>
      save(
        unchanged,
        () => api.patch<Profile>('/me/profile', changes),
        (me, profile) => ({ ...me, profile }),
      ),

    importProgress: (items: BrowserProgress) =>
      save(unchanged, () => api.post<Me>('/me/import', { items }), (_, fresh) => fresh),

    reload: async () => account?.refresh(() => api.get<Me>('/me', undefined, true)).catch(signOutIfExpired),
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(auth.hasLogin)
  const [account, setAccount] = useState<Account | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  /** Goes up on every sign-in, sign-out and retry, so a late answer to an older one is ignored. */
  const attempt = useRef(0)

  const me = useSyncExternalStore(
    useCallback((listener: () => void) => account?.subscribe(listener) ?? (() => {}), [account]),
    () => account?.get() ?? NOBODY,
  )

  const signOut = useCallback(() => {
    attempt.current++
    auth.signOut()
    setAccount((current) => {
      current?.close()
      return null
    })
    setLoadError(null)
    setSaveError(null)
    setSignedIn(false)
  }, [])

  const load = useCallback(async () => {
    const mine = ++attempt.current
    setLoadError(null)
    setSignedIn(true)
    try {
      const loaded = (await auth.restore()) ? await api.get<Me>('/me') : null
      if (mine !== attempt.current) return
      if (loaded) setAccount(createAccount(loaded))
      else signOut()
    } catch (error) {
      if (mine !== attempt.current) return
      if (error instanceof ApiError && error.status === 401) signOut()
      else setLoadError(messageOf(error))
    }
  }, [signOut])

  useEffect(() => {
    if (auth.hasLogin()) void load()
    return auth.watchSession(signOut)
  }, [load, signOut])

  const signIn = useCallback(
    async (id: string, password: string) => {
      const result = await auth.signIn(id, password)
      if (result.ok) void load()
      return result
    },
    [load],
  )

  const actions = useMemo(() => createActions(account, signOut, setSaveError), [account, signOut])

  useEffect(() => {
    if (!account) return
    let day = todayKey()
    let reloading = false
    // Another tab may have saved something since. A failed reload is tried again on the next focus.
    const reload = async () => {
      if (reloading) return
      reloading = true
      const now = todayKey()
      await actions.reload().then(() => (day = now), () => undefined)
      reloading = false
    }
    // A tab left open overnight has yesterday's count and streak.
    const checkDay = () => {
      if (todayKey() !== day) void reload()
    }
    const warnIfUnsent = (e: BeforeUnloadEvent) => {
      if (account.hasUnsent()) e.preventDefault()
    }
    const timer = setInterval(checkDay, 60_000)
    window.addEventListener('focus', reload)
    window.addEventListener('beforeunload', warnIfUnsent)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', reload)
      window.removeEventListener('beforeunload', warnIfUnsent)
    }
  }, [account, actions])

  const value = useMemo<Ctx>(
    () => ({
      signedIn,
      isAdmin: me.profile.isAdmin,
      signIn,
      signOut,
      profile: me.profile,
      done: [...me.items.resource, ...me.items.problem],
      registered: me.items.competition,
      solvedDaily: me.items.daily,
      activity: me.activity,
      streak: streakStats(me.activity, me.today),
      dailyGoal: me.dailyGoal,
      ...actions,
    }),
    [signedIn, me, signIn, signOut, actions],
  )

  if (loadError) {
    return <AccountFailed message={loadError} onRetry={load} onSignOut={signOut} />
  }
  if (signedIn && !account) return <AccountLoading />

  return (
    <AppCtx.Provider value={value}>
      {children}
      {account && <ImportOffer rollNo={me.profile.rollNo} onImport={actions.importProgress} />}
      {account && <WaitingNote />}
      {saveError && <SaveFailed message={saveError} onClose={() => setSaveError(null)} />}
    </AppCtx.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppCtx)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
