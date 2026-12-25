import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { CaseKind } from '@/data/cases'
import { AiFailure, NO_KEY, toFailure } from '../../ai/failure'
import { readKey, type ClaudeKey } from '../../ai/key'
import type { Prompt } from './instructions'
import { replyShape, type Reply } from './reply'

/* The only file here that knows about Claude. To use another model, write another `Marker` and give it to `routes.ts`. */

const MODEL = 'claude-haiku-5-5'
/** Its thinking and the feedback together. This caps what one check can cost. infra/README.md has the sum. */
const MAX_OUTPUT_TOKENS = 6000

export type Usage = { input: number; cacheRead: number; cacheWrite: number; output: number }

/** Both throw an `AiFailure` when the model is the problem. */
export type Marker = {
  /** Whether there is a model to ask. */
  ready: (signal: AbortSignal) => Promise<boolean>
  mark: (kind: CaseKind, prompt: Prompt, signal: AbortSignal) => Promise<{ reply: Reply; usage: Usage }>
}

export function claudeMarker(key: ClaudeKey | null): Marker {
  return {
    ready: async (signal) => Boolean(await readKey(key, signal)),

    async mark(kind, { system, user }, signal) {
      const apiKey = await readKey(key, signal)
      if (!apiKey) throw new AiFailure(NO_KEY, 'off', false)
      const shape = replyShape(kind)
      const client = new Anthropic({ apiKey, maxRetries: 0, logLevel: 'off' })
      let message: Anthropic.Message
      try {
        message = await client.messages.create(
          {
            model: MODEL,
            max_tokens: MAX_OUTPUT_TOKENS,
            // The rules are the same for every case of a kind, so a check soon after another reads them for less.
            system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
            messages: [{ role: 'user', content: user }],
            output_config: { effort: 'medium', format: zodOutputFormat(shape) },
          },
          { signal },
        )
      } catch (error) {
        const failure = toFailure(error, { timedOut: signal.aborted, worked: false })
        if (failure.details.status === 401) key?.forget()
        throw failure
      }

      const { stop_reason: stop, usage } = message
      if (stop === 'refusal') throw new AiFailure('Claude declined to check this answer.', 'declined', true)
      if (stop === 'max_tokens') throw new AiFailure('The feedback reached its length limit.', 'long', true)
      if (stop !== 'end_turn') throw new AiFailure('Claude stopped before the feedback was finished.', 'halfway', true, { stop })
      return {
        reply: read(message, shape),
        usage: {
          input: usage.input_tokens,
          cacheRead: usage.cache_read_input_tokens ?? 0,
          cacheWrite: usage.cache_creation_input_tokens ?? 0,
          output: usage.output_tokens,
        },
      }
    },
  }
}

function read(message: Anthropic.Message, shape: ReturnType<typeof replyShape>): Reply {
  const text = message.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('')
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    // The error would quote what Claude wrote, and that must not reach the log.
    throw new AiFailure('The feedback was not JSON.', 'halfway', true)
  }
  const parsed = shape.safeParse(value)
  if (parsed.success) return parsed.data
  const at = parsed.error.issues.map(({ path, code }) => `${path.join('.')} ${code}`).slice(0, 5)
  throw new AiFailure('The feedback did not have the shape that was asked for.', 'halfway', true, { at })
}
