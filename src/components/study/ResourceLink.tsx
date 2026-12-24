import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Resource } from '@/data/roles'

/** To its tracker if it has one, then to its page here or on another site. */
export function ResourceLink({
  resource,
  className,
  children,
}: {
  resource: Resource
  className: string
  children: ReactNode
}) {
  const { track, url } = resource
  if (track) return <Link to={`/study/${track}`} className={className}>{children}</Link>
  if (url?.startsWith('/')) return <Link to={url} className={className}>{children}</Link>
  if (url) return <a href={url} target="_blank" rel="noreferrer" className={className}>{children}</a>
  return <div className={className}>{children}</div>
}
