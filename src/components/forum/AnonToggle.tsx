import { Tick } from '@/components/ui/Field'

export function AnonToggle({
  value,
  onChange,
  name,
}: {
  value: boolean
  onChange: (v: boolean) => void
  name: string
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 text-xs max-sm:basis-full max-sm:flex-wrap max-sm:gap-y-0">
      <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm">
        <Tick checked={value} onChange={(e) => onChange(e.target.checked)} />
        Post anonymously
      </label>
      <span className="truncate text-muted max-sm:whitespace-normal max-sm:wrap-anywhere">{value ? 'Not counted in your streak' : `Posting as ${name}`}</span>
    </div>
  )
}
