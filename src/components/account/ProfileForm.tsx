import { useState, type FormEvent, type ReactNode } from 'react'
import type { Profile, ProfileUpdate } from '@shared/contracts/me'
import { Button } from '@/components/ui/Button'
import { Card, CardHead } from '@/components/ui/Card'
import { Input, Label, Select } from '@/components/ui/Field'
import { BRANCHES } from '@/data/user'
import { ApiError } from '@/lib/api'

const YEARS = ['1st year', '2nd year', '3rd year', '4th year', '5th year']
const FIELDS = ['name', 'branch', 'year', 'cgpa'] as const
type Field = (typeof FIELDS)[number]
type Failure = { field?: Field; message: string }

/** The API names the field it refused: `cgpa: Enter a CGPA from 0 to 10, like 8.74.` */
function readFailure(error: unknown): Failure {
  const message = error instanceof Error ? error.message : String(error)
  const [, name, text] = /^(\w+): (.+)$/.exec(message) ?? []
  const field = FIELDS.find((f) => f === name)
  return error instanceof ApiError && error.code === 'invalid' && field ? { field, message: text } : { message }
}

export function ProfileForm({
  profile,
  onSave,
}: {
  profile: Profile
  onSave: (changes: ProfileUpdate) => Promise<void>
}) {
  const { name, branch, year, cgpa } = profile
  const [draft, setDraft] = useState({ name, branch, year, cgpa })
  const [failure, setFailure] = useState<Failure | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const changed = FIELDS.some((f) => draft[f].trim() !== profile[f])

  function edit(field: Field, value: string) {
    setDraft((d) => ({ ...d, [field]: value }))
    setSaved(false)
    if (!failure?.field || failure.field === field) setFailure(null)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setFailure(null)
    try {
      await onSave(draft)
      setSaved(true)
    } catch (error) {
      setFailure(readFailure(error))
    } finally {
      setBusy(false)
    }
  }

  const field = (id: Field, label: string, control: ReactNode) => (
    <div>
      <Label>{label}</Label>
      {control}
      {failure?.field === id && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-xs text-danger">
          {failure.message}
        </p>
      )}
    </div>
  )

  const input = (id: Field, label: string) => ({
    'aria-label': label,
    'aria-invalid': failure?.field === id,
    'aria-describedby': failure?.field === id ? `${id}-error` : undefined,
    value: draft[id],
    onChange: (e: { target: { value: string } }) => edit(id, e.target.value),
  })

  return (
    <Card>
      <CardHead
        title="Your details"
        sub="Other students can see your name, roll number, branch and target roles. Friends also see your streak, how many things you did each day and how many problems you've solved. Your year, email and CGPA stay private."
      />
      <form onSubmit={submit} noValidate>
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          {field('name', 'Full name', <Input {...input('name', 'Full name')} autoComplete="name" maxLength={80} />)}
          <div>
            <Label>Roll number and email</Label>
            <p className="truncate py-2.5 text-sm text-muted" title={profile.email}>
              {profile.rollNo} · {profile.email}
            </p>
          </div>
          {field(
            'branch',
            'Branch',
            <Select {...input('branch', 'Branch')}>
              <option value="">Choose your branch</option>
              {BRANCHES.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </Select>,
          )}
          <div className="grid grid-cols-2 gap-4">
            {field(
              'year',
              'Year',
              <Select {...input('year', 'Year')}>
                <option value="">Choose</option>
                {YEARS.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </Select>,
            )}
            {field(
              'cgpa',
              'CGPA',
              <Input {...input('cgpa', 'CGPA')} inputMode="decimal" placeholder="Optional" maxLength={5} />,
            )}
          </div>
        </div>
        <div className="flex items-center justify-end gap-4 border-t border-line px-5 py-3.5">
          {failure && !failure.field && (
            <p role="alert" className="text-xs text-danger">
              {failure.message}
            </p>
          )}
          {saved && !changed && (
            <p role="status" className="text-xs text-muted">
              Saved
            </p>
          )}
          <Button type="submit" variant="primary" disabled={!changed || busy}>
            {busy ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </Card>
  )
}
