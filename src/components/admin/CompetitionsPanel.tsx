import {
  COMPETITION_SOURCES,
  COMPETITION_TAGS,
  competitionInput,
  type Competition,
  type CompetitionInput,
} from '@shared/contracts/competitions'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { LoadError, RowSkeletons } from '@/components/friends/Status'
import { Button } from '@/components/ui/Button'
import { Input, Select, Tick } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { EmptyState } from '@/components/ui/Page'
import { Table, Td, Th } from '@/components/ui/Table'
import { istDate, istTime } from '@/data/competitions'
import { ROLES, type RoleId } from '@/data/roles'
import { isWide } from '@/hooks/useWide'
import { useLeaving } from '@/hooks/useLeaving'
import { api, type ApiError } from '@/lib/api'

const HINTS: Partial<Record<keyof CompetitionInput, string>> = {
  title: 'Use 3 to 140 characters.',
  org: 'Use 2 to 80 characters.',
  url: 'Paste the full link to the official page, starting with https://.',
  startsAt: 'Set a date and time.',
  timeLabel: 'Say what the date means, in up to 60 characters.',
  durationMins: 'Use whole minutes, or leave it empty.',
  prize: 'Use up to 80 characters.',
  team: 'Use up to 40 characters.',
  roles: 'Pick at least one role.',
}

/** The `datetime-local` value for a moment, on Indian time. */
const toLocalInput = (iso: string) =>
  new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).slice(0, 16).replace(' ', 'T')

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  )
}

function CompetitionForm({
  editing,
  onClose,
  onSaved,
}: {
  editing: Competition | null
  onClose: () => void
  onSaved: (saved: Competition) => void
}) {
  const [form, setForm] = useState({
    title: editing?.title ?? '',
    org: editing?.org ?? '',
    source: editing?.source ?? 'Unstop',
    tag: editing?.tag ?? 'Case Comp',
    url: editing?.url ?? '',
    startsAt: editing ? toLocalInput(editing.startsAt) : '',
    timeLabel: editing?.timeLabel ?? 'Registration closes',
    durationMins: editing?.durationMins ? String(editing.durationMins) : '',
    prize: editing?.prize ?? '',
    team: editing?.team ?? '',
  })
  const [roles, setRoles] = useState<RoleId[]>(editing?.roles ?? [])
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({})
  const [failure, setFailure] = useState('')
  const [saving, setSaving] = useState(false)

  const field = (name: keyof typeof form) => ({
    value: form[name],
    'aria-invalid': Boolean(errors[name]),
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }),
  })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const parsed = competitionInput.safeParse({
      ...form,
      roles,
      startsAt: form.startsAt && `${form.startsAt}:00+05:30`,
      durationMins: form.durationMins ? Number(form.durationMins) : null,
      prize: form.prize.trim() || null,
      team: form.team.trim() || null,
    })
    if (!parsed.success) {
      const names = parsed.error.issues.map((issue) => issue.path[0] as keyof CompetitionInput)
      setErrors(Object.fromEntries(names.map((name) => [name, HINTS[name]])))
      return
    }
    setErrors({})
    setFailure('')
    setSaving(true)
    try {
      onSaved(
        editing
          ? await api.patch<Competition>(`/competitions/${editing.id}`, parsed.data)
          : await api.post<Competition>('/competitions', parsed.data),
      )
    } catch (error) {
      setFailure((error as ApiError).message)
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={editing ? 'Edit competition' : 'Add a competition'}
      footer={
        <>
          {failure && (
            <p role="alert" className="mr-auto text-xs text-danger">
              {failure}
            </p>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="competition-form" disabled={saving}>
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Add'}
          </Button>
        </>
      }
    >
      <form id="competition-form" noValidate onSubmit={save} className="space-y-4">
        <Field label="Name" error={errors.title}>
          <Input autoFocus={isWide()} {...field('title')} />
        </Field>
        <Field label="Official page" error={errors.url}>
          <Input type="url" placeholder="https://" {...field('url')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Organiser" error={errors.org}>
            <Input {...field('org')} />
          </Field>
          <Field label="Where it’s listed">
            <Select {...field('source')}>
              {COMPETITION_SOURCES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
          <Field label="Type">
            <Select {...field('tag')}>
              {COMPETITION_TAGS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <Field label="Date and time (IST)" error={errors.startsAt}>
            <Input type="datetime-local" {...field('startsAt')} />
          </Field>
          <Field label="What the date means" error={errors.timeLabel}>
            <Input {...field('timeLabel')} />
          </Field>
          <Field label="Length in minutes" error={errors.durationMins}>
            <Input type="number" min={1} placeholder="Contests only" {...field('durationMins')} />
          </Field>
          <Field label="Prize, if stated" error={errors.prize}>
            <Input {...field('prize')} />
          </Field>
          <Field label="Team size, if stated" error={errors.team}>
            <Input placeholder="2–4 people" {...field('team')} />
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-xs font-medium">Roles it helps with</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {ROLES.map((r) => (
              <label key={r.id} className="flex cursor-pointer items-center gap-2 text-sm">
                <Tick
                  checked={roles.includes(r.id)}
                  onChange={(e) => setRoles(e.target.checked ? [...roles, r.id] : roles.filter((x) => x !== r.id))}
                />
                {r.label}
              </label>
            ))}
          </div>
          {errors.roles && <p className="mt-1 text-xs text-danger">{errors.roles}</p>}
        </fieldset>
      </form>
    </Modal>
  )
}

export default function CompetitionsPanel() {
  const [list, setList] = useState<Competition[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [form, setForm] = useState<{ editing: Competition | null } | null>(null)
  const [removing, setRemoving] = useState<Competition | null>(null)
  const [removeError, setRemoveError] = useState('')
  const [isRemoving, setIsRemoving] = useState(false)
  const leaving = useLeaving()

  const load = useCallback(() => {
    const { signal } = leaving.current
    setLoadError('')
    api.get<Competition[]>('/competitions', signal).then(setList, (e: ApiError) => !signal.aborted && setLoadError(e.message))
  }, [leaving])
  useEffect(load, [load])

  const closeForm = useCallback(() => setForm(null), [])
  const closeRemove = useCallback(() => setRemoving(null), [])

  const saved = (item: Competition) => {
    setList((now) =>
      [...(now ?? []).filter((c) => c.id !== item.id), item].sort(
        (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
      ),
    )
    closeForm()
  }

  const remove = async (item: Competition) => {
    setRemoveError('')
    setIsRemoving(true)
    try {
      await api.delete(`/competitions/${item.id}`)
      setList((now) => now && now.filter((c) => c.id !== item.id))
      closeRemove()
    } catch (e) {
      setRemoveError((e as ApiError).message)
    }
    setIsRemoving(false)
  }

  let body: ReactNode
  if (loadError) {
    body = <LoadError message={`The competitions didn’t load. ${loadError}`} onRetry={load} />
  } else if (!list) {
    body = <RowSkeletons rows={6} />
  } else if (!list.length) {
    body = <EmptyState title="No open competitions" sub="Add one and it shows up on the Competitions page straight away." />
  } else {
    body = (
      <Table>
        <thead>
          <tr>
            <Th>Competition</Th>
            <Th className="w-60">Date (IST)</Th>
            <Th className="w-36">Listed on</Th>
            <Th className="w-40"><span className="sr-only">Actions</span></Th>
          </tr>
        </thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.id}>
              <Td main>
                <a
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={c.title}
                  className="tap block truncate font-medium hover:underline"
                >
                  {c.title}
                </a>
                <p className="truncate text-xs text-muted">{c.org}</p>
              </Td>
              <Td label="Date (IST)" className="tabular-nums">
                {istDate(c.startsAt)}, {istTime(c.startsAt)}
                <p className="truncate text-xs text-muted">{c.timeLabel}</p>
              </Td>
              <Td label="Listed on" className="text-muted">{c.source}</Td>
              <Td className="whitespace-nowrap text-right">
                <Button size="sm" variant="ghost" aria-label={`Edit ${c.title}`} onClick={() => setForm({ editing: c })}>
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="-mr-3"
                  aria-label={`Remove ${c.title}`}
                  onClick={() => {
                    setRemoveError('')
                    setRemoving(c)
                  }}
                >
                  Remove
                </Button>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    )
  }

  return (
    <section>
      <div className="mb-8 flex items-center justify-between gap-6 max-sm:flex-col max-sm:items-start max-sm:gap-4">
        <p className="text-sm text-muted">
          Closed listings disappear by themselves. Codeforces and LeetCode contests are added automatically.
        </p>
        <Button variant="primary" onClick={() => setForm({ editing: null })}>
          Add a competition
        </Button>
      </div>
      {body}
      {form && <CompetitionForm editing={form.editing} onClose={closeForm} onSaved={saved} />}
      {removing && (
        <Modal
          open
          onClose={closeRemove}
          title={`Remove ${removing.title}?`}
          sub="Students stop seeing it, and it leaves their calendars here. You can’t undo this."
          footer={
            <>
              {removeError && (
                <p role="alert" className="mr-auto text-xs text-danger">
                  {removeError}
                </p>
              )}
              <Button onClick={closeRemove}>Keep it</Button>
              <Button variant="danger" disabled={isRemoving} onClick={() => remove(removing)}>
                {isRemoving ? 'Removing…' : 'Remove'}
              </Button>
            </>
          }
        />
      )}
    </section>
  )
}
