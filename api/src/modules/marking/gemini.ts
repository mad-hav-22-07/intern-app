import { AiFailure } from '../../ai/failure'

/* The only file here that knows about Gemini. The key is read on the server and never reaches a browser.
   On a laptop it comes from GEMINI_API_KEY in .env.local. Free-tier keys are for made-up test answers only:
   Google may use what they are sent, so real students need a paid-tier key. */

const URL = 'https://generativelanguage.googleapis.com/v1beta/interactions'
/** The version of the Interactions API the request is written for. */
const API_REVISION = '2026-05-20'
/** Tested on the tea case: 12 of 12 labels matched ours, about 7 seconds a marking. */
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite'

export type Usage = { inputTokens: number; outputTokens: number }

export type Marker = {
  ready: () => boolean
  /** The model's reply as JSON, not yet checked. Throws an `AiFailure` when the model is the problem. */
  mark: (prompt: string, signal: AbortSignal) => Promise<{ reply: unknown; usage: Usage }>
}

type Interaction = {
  steps?: { type?: string; content?: { type?: string; text?: string }[] }[]
  usage?: { total_input_tokens?: number; total_output_tokens?: number }
}

function failureFor(status: number): AiFailure {
  if (status === 400) return new AiFailure('Gemini refused the request. The request built in gemini.ts is probably wrong.', 'broken', false, { status })
  if (status === 401 || status === 403) return new AiFailure('Gemini refused the API key. Check GEMINI_API_KEY.', 'broken', false, { status })
  if (status === 404) return new AiFailure('Gemini has no model with the name in GEMINI_MODEL.', 'broken', false, { status })
  if (status === 429) return new AiFailure('Gemini’s rate limit for this key is reached. It passes by itself.', 'busy', false, { status })
  if (status === 503) return new AiFailure('Gemini is overloaded. It passes by itself.', 'busy', false, { status })
  return new AiFailure('Gemini had an error of its own. It passes by itself.', 'unreachable', true, { status })
}

/** The first JSON object in the reply text. */
export function jsonIn(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) throw new AiFailure('Gemini’s reply had no JSON in it.', 'halfway', true)
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    throw new AiFailure('Gemini’s reply was not whole JSON.', 'halfway', true)
  }
}

export function geminiMarker(env = process.env, send: typeof fetch = fetch): Marker {
  const key = env.GEMINI_API_KEY?.trim() || null
  const model = env.GEMINI_MODEL?.trim() || DEFAULT_MODEL
  return {
    ready: () => key !== null,
    async mark(prompt, signal) {
      if (!key) throw new AiFailure('There is no GEMINI_API_KEY.', 'off', false)
      let response: Response
      try {
        response = await send(URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': key, 'api-revision': API_REVISION },
          // store: false, so Google doesn't keep the interaction.
          body: JSON.stringify({ model, input: prompt, store: false, generation_config: { temperature: 0 } }),
          signal,
        })
      } catch (error) {
        if (signal.aborted) throw new AiFailure('Gemini took too long to answer.', 'slow', true)
        throw new AiFailure('Gemini couldn’t be reached.', 'unreachable', false, { type: (error as Error).name })
      }
      if (!response.ok) throw failureFor(response.status)
      let data: Interaction
      try {
        data = (await response.json()) as Interaction
      } catch {
        throw new AiFailure(signal.aborted ? 'Gemini took too long to answer.' : 'Gemini’s reply broke off.', signal.aborted ? 'slow' : 'halfway', true)
      }
      const text = (data.steps ?? [])
        .filter((step) => step.type === 'model_output')
        .flatMap((step) => step.content ?? [])
        .filter((part) => part.type === 'text')
        .map((part) => part.text ?? '')
        .join('')
      return {
        reply: jsonIn(text),
        usage: { inputTokens: data.usage?.total_input_tokens ?? 0, outputTokens: data.usage?.total_output_tokens ?? 0 },
      }
    },
  }
}
