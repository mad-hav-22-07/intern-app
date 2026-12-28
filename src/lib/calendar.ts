import { endsAt, type Competition } from '@/data/competitions'

/** 20260906T023000Z */
const stamp = (at: number) => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, '')

const escape = (text: string) => text.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n')

/** The format wants lines of at most 75 bytes. A longer one goes on after a line break and a space. */
function fold(line: string) {
  let size = 0
  return [...line]
    .map((char) => {
      const bytes = new TextEncoder().encode(char).length
      size += bytes
      if (size <= 75) return char
      size = 1 + bytes
      return `\r\n ${char}`
    })
    .join('')
}

/** A contest fills its own time. A deadline becomes the half hour that ends at it. */
function event(c: Competition) {
  const end = endsAt(c)
  return {
    title: c.durationMins ? c.title : `${c.title}: ${c.timeLabel.toLowerCase()}`,
    start: stamp(c.durationMins ? Date.parse(c.startsAt) : end - 30 * 60_000),
    end: stamp(end),
    details: [c.org, c.prize && `Prize: ${c.prize}`, c.team, c.url].filter(Boolean).join('\n'),
  }
}

const reminder = (trigger: string, text: string) => [
  'BEGIN:VALARM',
  `TRIGGER${trigger}`,
  'ACTION:DISPLAY',
  `DESCRIPTION:${escape(text)}`,
  'END:VALARM',
]

export function toIcs(comps: Competition[]): string {
  const events = comps.flatMap((c) => {
    const { title, start, end, details } = event(c)
    // A deadline is at the end of its half hour.
    const from = c.durationMins ? '' : ';RELATED=END'
    return [
      'BEGIN:VEVENT',
      `UID:${c.id}@internship-prep-drive`,
      `DTSTAMP:${stamp(Date.now())}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${escape(title)}`,
      `DESCRIPTION:${escape(details)}`,
      `URL:${c.url}`,
      ...reminder(`${from}:-PT24H`, `Tomorrow: ${title}`),
      ...reminder(`${from}:-PT1H`, `In an hour: ${title}`),
      'END:VEVENT',
    ]
  })
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Internship Prep//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Internship Prep',
    ...events,
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n')
}

export function downloadIcs(comps: Competition[]) {
  const url = URL.createObjectURL(new Blob([toIcs(comps)], { type: 'text/calendar;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'competitions.ics'
  a.click()
  // Revoking straight away cancels the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 2_000)
}

export function googleCalendarUrl(c: Competition): string {
  const { title, start, end, details } = event(c)
  const params = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${start}/${end}`, details })
  return `https://calendar.google.com/calendar/render?${params}`
}
