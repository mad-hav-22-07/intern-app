import { useRole } from '@/context/useRole'
import { ROLES } from '@/data/roles'

/**
 * For pages outside Prepare. They open on the current role, and `?profile=` asks for another one or for
 * `all`. `shown` is undefined when every role is.
 */
export function useShownRole(params: URLSearchParams) {
  const { role: current } = useRole()
  const asked = params.get('profile')
  const shown = asked === 'all' ? undefined : (ROLES.find((r) => r.id === asked) ?? current)
  /** The value for `profile`. The current role needs none, so the page follows the sidebar. */
  const addressOf = (id: string) => (id === (current?.id ?? 'all') ? '' : id)
  return { current, shown, addressOf }
}
