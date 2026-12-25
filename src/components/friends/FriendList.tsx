import type { Friend } from '@shared/contracts/friends'
import { Button } from '@/components/ui/Button'
import { Table, Td, Th } from '@/components/ui/Table'
import { ROLE_MAP } from '@/data/roles'
import { PersonName } from './PersonName'

export function FriendList({ friends, onChallenge }: { friends: Friend[]; onChallenge: (friend: Friend) => void }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Name</Th>
          <Th className="w-[25%]">Preparing for</Th>
          <Th className="w-20 text-right">Streak</Th>
          <Th className="w-28"><span className="sr-only">Challenge</span></Th>
        </tr>
      </thead>
      <tbody>
        {friends.map((f) => (
          <tr key={f.id}>
            <Td main><PersonName person={f} linked /></Td>
            <Td label="Preparing for" className="text-xs text-muted max-sm:basis-full">{f.targetRoles.map((r) => ROLE_MAP[r].label).join(', ')}</Td>
            <Td label="Streak" className="text-right tabular-nums">
              {f.streak} {f.streak === 1 ? 'day' : 'days'}
            </Td>
            <Td className="text-right">
              <Button size="sm" aria-label={`Challenge ${f.name}`} onClick={() => onChallenge(f)}>Challenge</Button>
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}
