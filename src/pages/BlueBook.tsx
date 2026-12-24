import { Link } from 'react-router-dom'
import { Entries } from '@/components/bluebook/Entries'
import { WriteUps } from '@/components/bluebook/WriteUps'
import { buttonClass } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { useFilterParams } from '@/hooks/useFilterParams'
import { useShownRole } from '@/hooks/useShownRole'

const VIEWS = ['companies', 'numbers', 'links'] as const

export default function BlueBook() {
  // Filters live in the address, so Back returns to the same list.
  const filters = useFilterParams()
  const { params, set } = filters
  const { current, shown } = useShownRole(params)
  const view = VIEWS.find((v) => v === params.get('view')) ?? 'companies'

  return (
    <>
      <PageHeader
        title="Blue Book"
        sub="How companies hired interns from IIT Madras, from the placement cell’s last three Blue Books."
        actions={
          <Link to={`/assistant${shown && shown !== current ? `?role=${shown.id}` : ''}`} className={buttonClass()}>
            Ask the assistant
          </Link>
        }
      />
      <div className="mb-8">
        <Tabs
          label="View"
          value={view}
          onChange={(v) => set({ view: v === 'companies' ? '' : v })}
          items={[
            { value: 'companies', label: 'Companies' },
            { value: 'numbers', label: 'Numbers' },
            { value: 'links', label: 'Write-ups and guides' },
          ]}
        />
      </div>
      {view === 'links' ? <WriteUps filters={filters} /> : <Entries filters={filters} asNumbers={view === 'numbers'} />}
    </>
  )
}
