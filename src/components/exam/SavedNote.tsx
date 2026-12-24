import { Link } from 'react-router-dom'
import type { RoleId } from '@/data/roles'

/** Says where a finished paper can be found again. The list shows one role, so the link names the paper's. */
export function SavedNote({ role }: { role: RoleId }) {
  return (
    <p className="text-sm">
      Saved. You can open this again whenever you like, in{' '}
      <Link to={`/attempts?role=${role}`} className="link">
        My attempts
      </Link>
      . Only you can see it.
    </p>
  )
}
