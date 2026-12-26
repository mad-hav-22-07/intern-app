import { useState } from 'react'
import { cn } from '@/lib/cn'

/**
 * A company's logo from Google's favicon service, or its initials when there is no icon, which is
 * common. Google sees the company's domain but nothing about the student.
 */

/** "Boston Consulting Group" -> "BC"; "Adobe" -> "Ad". */
function initialsOf(name: string) {
  const words = name
    .replace(/[()]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !/^(the|and|&|pvt|private|limited|ltd|inc|llp|india)$/i.test(w))
  if (!words.length) return name.slice(0, 2).toUpperCase()
  if (words.length === 1) return words[0].slice(0, 2)
  return (words[0][0] + words[1][0]).toUpperCase()
}

export function CompanyLogo({
  name,
  domain,
  size = 40,
  className,
}: {
  name: string
  domain?: string
  /** Rendered box in px. The icon is fetched at 128 and downscaled, so it stays crisp. */
  size?: number
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const showImage = !!domain && !failed

  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center overflow-hidden rounded-lg border border-line',
        showImage ? 'bg-paper' : 'bg-surface',
        className,
      )}
      style={{ width: size, height: size }}
    >
      {showImage ? (
        <img
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          aria-hidden
          onError={() => setFailed(true)}
          className="size-full object-contain p-1.5"
        />
      ) : (
        <span
          className="font-semibold text-muted"
          style={{ fontSize: Math.max(10, Math.round(size * 0.34)) }}
          aria-hidden
        >
          {initialsOf(name)}
        </span>
      )}
    </span>
  )
}
