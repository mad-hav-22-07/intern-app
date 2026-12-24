import { Select } from '@/components/ui/Field'
import { ROLES } from '@/data/roles'

/** The one control that widens a page outside Prepare to other roles. Goes with `useShownRole`. */
export function RoleSelect({ shown, onChange }: { shown?: string; onChange: (id: string) => void }) {
  return (
    <div className="w-40">
      <Select aria-label="Role" value={shown ?? 'all'} onChange={(e) => onChange(e.target.value)}>
        <option value="all">All roles</option>
        {ROLES.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label}
          </option>
        ))}
      </Select>
    </div>
  )
}
