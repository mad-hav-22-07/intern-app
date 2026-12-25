import { setTimeout as wait } from 'node:timers/promises'
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { z } from 'zod'
import { AiFailure, NO_KEY, toFailure } from './failure'
import { readKey, type ClaudeKey } from './key'
import { timeLeft } from './reply'

export const MODEL = 'claude-haiku-5-5'

/** A second try needs this long for its reply. One that is cut off costs money, and counts for the student. */
const REPLY_MS = 20_000

/** `system` holds the rules, which are kept so that the next request reads them for less. `user` holds the case at hand. */
export type Prompt = { system: string; user: string }
export type Usage = { input: number; cacheRead: number; cacheWrite: number; output: number }

export const usageOf = (usage: Anthropic.Usage): Usage => ({
  input: usage.input_tokens,
  cacheRead: usage.cache_read_input_tokens ?? 0,
  cacheWrite: usage.cache_creation_input_tokens ?? 0,
  output: usage.output_tokens,
})

/** Throws an `AiFailure` if there is no key. */
async function clientFor(key: ClaudeKey | null, signal: AbortSignal): Promise<Anthropic> {
  const apiKey = await readKey(key, signal)
  if (!apiKey) throw new AiFailure(NO_KEY, 'off', false)
  return new Anthropic({ apiKey, maxRetries: 0, logLevel: 'off' })
}

/** What went wrong with a request. A key that Claude refuses is read again next time. */
function failed(key: ClaudeKey | null, error: unknown, signal: AbortSignal, worked: boolean): AiFailure {
  const failure = toFailure(error, { timedOut: signal.aborted, worked })
  if (failure.details.status === 401) key?.forget()
  return failure
}

/** What a student sent, by its time limit, if it has had its second try. The three requests of one question share it. */
const triedAgain = new WeakSet<AbortSignal>()

/** After Claude refused a request, which costs nothing. Waits as long as Claude asks for, if it says so and there is time. */
async function canTryAgain(error: unknown, signal: AbortSignal): Promise<boolean> {
  if (!(error instanceof Anthropic.APIError) || (error.status ?? 0) < 400 || triedAgain.has(signal)) return false
  if (toFailure(error, { timedOut: false, worked: false }).why !== 'busy') return false
  const waitMs = Number(error.headers?.get('retry-after') ?? NaN) * 1000
  if (!(waitMs >= 0 && waitMs + REPLY_MS <= timeLeft(signal))) return false
  triedAgain.add(signal)
  await wait(waitMs)
  return true
}

/**
 * The words of a reply as they are written, and the whole message at the end. Throws an `AiFailure` when Claude is
 * the problem. `worked`: Claude has already done something for this student. `written`: they have already got text.
 */
export async function* streamReply(
  key: ClaudeKey | null,
  body: Omit<Anthropic.MessageStreamParams, 'model'>,
  signal: AbortSignal,
  { worked, written } = { worked: false, written: false },
): AsyncGenerator<string, Anthropic.Message> {
  const client = await clientFor(key, signal)
  let begun = false
  for (;;) {
    try {
      const stream = client.messages.stream({ model: MODEL, ...body }, { signal })
      for await (const event of stream) {
        begun = true
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') yield event.delta.text
      }
      return await stream.finalMessage()
    } catch (error) {
      if (begun || written || !(await canTryAgain(error, signal))) throw failed(key, error, signal, worked || begun)
    }
  }
}

type Asked<S extends z.ZodType> = {
  prompt: Prompt
  shape: S
  /** Its thinking and the reply together. This caps what one request can cost. */
  maxTokens: number
  /** What the log calls the reply, such as `feedback`. */
  name: string
  signal: AbortSignal
}

/** A reply in one piece that has the shape asked for. Throws an `AiFailure` when there is none. */
export async function askForJson<S extends z.ZodType>(
  key: ClaudeKey | null,
  { prompt: { system, user }, shape, maxTokens, name, signal }: Asked<S>,
): Promise<{ reply: z.output<S>; usage: Usage }> {
  const client = await clientFor(key, signal)
  const send = () =>
    client.messages.create(
      {
        model: MODEL,
        max_tokens: maxTokens,
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: user }],
        output_config: { effort: 'medium', format: zodOutputFormat(shape) },
      },
      { signal },
    )
  let message: Anthropic.Message
  try {
    message = await send().catch(async (error) => {
      if (await canTryAgain(error, signal)) return send()
      throw error
    })
  } catch (error) {
    throw failed(key, error, signal, false)
  }
  checkStop(message.stop_reason, name)
  return { reply: read(message, shape, name), usage: usageOf(message.usage) }
}

export function checkStop(stop: Anthropic.Message['stop_reason'], name: string) {
  if (stop === 'refusal') throw new AiFailure(`Claude declined to write the ${name}.`, 'declined', true)
  if (stop === 'max_tokens') throw new AiFailure(`The ${name} reached its length limit.`, 'long', true)
  if (stop !== 'end_turn') throw new AiFailure(`Claude stopped before the ${name} was finished.`, 'halfway', true, { stop })
}

function read<S extends z.ZodType>(message: Anthropic.Message, shape: S, name: string): z.output<S> {
  const text = message.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('')
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    // The error would quote what Claude wrote, and that must not reach the log.
    throw new AiFailure(`The ${name} was not JSON.`, 'halfway', true)
  }
  const parsed = shape.safeParse(value)
  if (parsed.success) return parsed.data
  const at = parsed.error.issues.map(({ path, code }) => `${path.join('.')} ${code}`).slice(0, 5)
  throw new AiFailure(`The ${name} did not have the shape that was asked for.`, 'halfway', true, { at })
}
