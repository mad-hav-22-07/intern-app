import type { TopicId } from '@shared/contracts/forum'

export const TOPICS: { id: TopicId; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'sde', label: 'SDE' },
  { id: 'quant', label: 'Quant' },
  { id: 'consult', label: 'Consulting' },
  { id: 'finance', label: 'Finance' },
  { id: 'aiml', label: 'AI / ML & Data' },
  { id: 'fmcg', label: 'FMCG' },
  { id: 'core', label: 'Core' },
]

export const TOPIC_LABEL = Object.fromEntries(TOPICS.map((t) => [t.id, t.label])) as Record<TopicId, string>

/** "Interview Experience" is how it is stored. */
export const flairLabel = (flair: string) => flair[0] + flair.slice(1).toLowerCase()
