import { useEffect, useState } from 'react'

/** Blank at first, because most loads finish before a message could be read. */
export function Loading({ what = 'Loading' }: { what?: string }) {
  const [stage, setStage] = useState<'blank' | 'loading' | 'slow'>('blank')

  useEffect(() => {
    const loading = setTimeout(() => setStage('loading'), 400)
    const slow = setTimeout(() => setStage('slow'), 5000)
    return () => {
      clearTimeout(loading)
      clearTimeout(slow)
    }
  }, [])

  return (
    <div role="status" className="grid min-h-[60dvh] place-items-center p-8 text-center text-sm">
      {stage !== 'blank' && (
        <div>
          <p className="font-medium">{what}</p>
          {stage === 'slow' && (
            <p className="mt-1 text-muted">
              The first visit in a while can take up to 30 seconds. No need to refresh.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
