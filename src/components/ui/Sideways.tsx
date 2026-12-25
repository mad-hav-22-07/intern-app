import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** A box for what has to stay wide, such as a table of figures. On a phone it says when there is more to the side. */
export function Sideways({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [hasMore, setHasMore] = useState(false)

  useLayoutEffect(() => {
    const el = box.current!
    const measure = () => setHasMore(el.scrollWidth > el.clientWidth + 1)
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [children])

  return (
    <>
      <div ref={box} className={cn('scroll-thin', className ?? 'overflow-x-auto')}>{children}</div>
      {hasMore && <p className="mt-1.5 text-xs text-muted lg:hidden">Swipe sideways to see all of it.</p>}
    </>
  )
}
