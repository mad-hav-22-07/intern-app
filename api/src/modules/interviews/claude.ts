import { askForJson, checkStop, clientFor, MODEL, usageOf, type Prompt, type Usage } from '../../ai/claude'
import { toFailure } from '../../ai/failure'
import { readKey, type ClaudeKey } from '../../ai/key'
import { reviewShape, type ReviewReply } from './reply'

/* The only file here that knows about Claude. To use another model, write another `Interviewer` and give it to `routes.ts`. */

/** Each is its thinking and its reply together. They cap what an interview can cost. infra/README.md has the sum. */
const MAX_LINE_TOKENS = 1500
const MAX_REVIEW_TOKENS = 6000

/** All of them throw an `AiFailure` when the model is the problem. */
export type Interviewer = {
  /** Whether there is a model to ask. */
  ready: (signal: AbortSignal) => Promise<boolean>
  /** Plain text, piece by piece, and what it took at the end. */
  say: (prompt: Prompt, signal: AbortSignal) => AsyncGenerator<string, Usage>
  review: (asked: number[], prompt: Prompt, signal: AbortSignal) => Promise<{ reply: ReviewReply; usage: Usage }>
}

export function claudeInterviewer(key: ClaudeKey | null): Interviewer {
  return {
    ready: async (signal) => Boolean(await readKey(key, signal)),

    async *say({ system, user }, signal) {
      const client = await clientFor(key, signal)
      let begun = false
      try {
        const stream = client.messages.stream(
          {
            model: MODEL,
            max_tokens: MAX_LINE_TOKENS,
            system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
            messages: [{ role: 'user', content: user }],
            // The student waits for a sentence, and what is right is in our notes.
            output_config: { effort: 'low' },
          },
          { signal },
        )
        for await (const event of stream) {
          begun = true
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') yield event.delta.text
        }
        const { stop_reason, usage } = await stream.finalMessage()
        checkStop(stop_reason, 'line')
        return usageOf(usage)
      } catch (error) {
        const failure = toFailure(error, { timedOut: signal.aborted, worked: begun })
        if (failure.details.status === 401) key?.forget()
        throw failure
      }
    },

    review: (asked, prompt, signal) =>
      askForJson(key, { prompt, shape: reviewShape(asked), maxTokens: MAX_REVIEW_TOKENS, name: 'review', signal }),
  }
}
