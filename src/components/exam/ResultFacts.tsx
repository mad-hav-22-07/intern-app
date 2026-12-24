/** A student's own numbers beside the score ring. */
export function ResultFacts({ facts }: { facts: [label: string, value: string][] }) {
  return (
    <dl className="max-w-md divide-y divide-line text-sm">
      {facts.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-2">
          <dt className="text-muted">{label}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
