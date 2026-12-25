import { api } from '@/lib/api'

let asked = false

/**
 * Starts the sleeping database while someone types their password. Once per page load, and a failure is
 * silent: signing in works without it, only slower.
 */
export function wakeDatabase() {
  if (asked) return
  asked = true
  api.post('/wake').catch(() => undefined)
}
