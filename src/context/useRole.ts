import { useEffect, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useApp } from '@/context/AppContext'
import { ROLE_MAP, type Role, type RoleId } from '@/data/roles'

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

function remember(key: string, role: RoleId) {
  localStorage.setItem(key, role)
  listeners.forEach((listener) => listener())
}

/**
 * The one role everything under Prepare shows. `?role=` in the address wins, then the student's last
 * choice in this browser, then their first role. Undefined until they have picked a role.
 */
export function useRole(): { role: Role | undefined; choose: (id: RoleId) => void } {
  const { profile } = useApp()
  const [params, setParams] = useSearchParams()
  const own = profile.targetRoles
  const key = `ipd.role.v1:${profile.id}`
  const saved = useSyncExternalStore(subscribe, () => localStorage.getItem(key))

  const asked = params.get('role')
  const inAddress = asked && Object.hasOwn(ROLE_MAP, asked) ? (asked as RoleId) : undefined
  const id = inAddress ?? own.find((r) => r === saved) ?? own[0]

  // A link to one of their own roles switches to it. Any other role is only a visit. This must not run
  // again when `saved` changes, or it would undo `choose` before the address has caught up.
  const isOwn = !!inAddress && own.includes(inAddress)
  useEffect(() => {
    if (isOwn) remember(key, inAddress)
  }, [key, inAddress, isOwn])

  function choose(next: RoleId) {
    remember(key, next)
    if (!params.has('role') && !params.has('topic')) return
    setParams(
      (now) => {
        now.delete('role')
        now.delete('topic')
        return now
      },
      { replace: true },
    )
  }

  return { role: ROLE_MAP[id], choose }
}
