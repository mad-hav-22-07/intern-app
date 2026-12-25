import { useEffect, useState } from 'react'
import type { AssistantStatus } from '@shared/contracts/assistant'
import { api } from '@/lib/api'

/** Whether the assistant, the interviewer and the check of cases are on. They share one key. True until the server says no. */
export function useHasClaude(isNeeded = true) {
  const [on, setOn] = useState(true)
  useEffect(() => {
    if (isNeeded) api.get<AssistantStatus>('/assistant').then((status) => setOn(status.on), () => undefined)
  }, [isNeeded])
  return on
}
