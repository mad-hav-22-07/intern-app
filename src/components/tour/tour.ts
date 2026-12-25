let listener: (() => void) | null = null

/** Starts the tour from its first step. Does nothing on the two editor pages on a laptop, which have no sidebar to show. */
export function startTour() {
  listener?.()
}

export function onStartTour(start: () => void) {
  listener = start
  return () => {
    if (listener === start) listener = null
  }
}

const key = (rollNo: string) => `ipd.tour.v1:${rollNo}`

/** Per student, because two people can share a laptop. */
export const hasSeenTour = (rollNo: string) => localStorage.getItem(key(rollNo)) !== null
export const rememberTour = (rollNo: string) => localStorage.setItem(key(rollNo), 'seen')
