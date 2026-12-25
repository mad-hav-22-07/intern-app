import type { InputEvent } from 'react'
import { isWide } from '@/hooks/useWide'

const STRAIGHT: Record<string, string> = { '‘': "'", '’': "'", '“': '"', '”': '"', '—': '--' }

/** For fields with code. An iPhone types curly quotes and turns two dashes into a long one, which no language accepts. */
export function straightQuotes(e: InputEvent<HTMLTextAreaElement>) {
  const straight = STRAIGHT[e.data]
  if (!straight || isWide()) return
  e.preventDefault()
  document.execCommand('insertText', false, straight)
}
