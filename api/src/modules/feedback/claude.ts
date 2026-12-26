import type { CheckedKind } from '@shared/contracts/feedback'
import { askForJson, type Usage } from '../../ai/claude'
import { readKey, type ClaudeKey } from '../../ai/key'
import type { Prompt } from './instructions'
import { replyShape, type Reply } from './reply'

/* The only file here that knows about Claude. To use another model, write another `Marker` and give it to `routes.ts`. */

/** Its thinking and the feedback together. This caps what one check can cost. infra/README.md has the sum. */
const MAX_OUTPUT_TOKENS = 6000

export type { Usage }

/** Both throw an `AiFailure` when the model is the problem. */
export type Marker = {
  /** Whether there is a model to ask. */
  ready: (signal: AbortSignal) => Promise<boolean>
  mark: (kind: CheckedKind, prompt: Prompt, signal: AbortSignal) => Promise<{ reply: Reply; usage: Usage }>
}

export function claudeMarker(key: ClaudeKey | null): Marker {
  return {
    ready: async (signal) => Boolean(await readKey(key, signal)),
    mark: (kind, prompt, signal) =>
      askForJson(key, { prompt, shape: replyShape(kind), maxTokens: MAX_OUTPUT_TOKENS, name: 'feedback', signal }),
  }
}
