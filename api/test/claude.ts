/* A stand-in for Claude that writes its replies in the formats of the Messages API. */

export type Reply = {
  text?: string[]
  /** Tools it asks for: a name and an input. */
  look?: [name: string, input: object][]
  stop?: string | null
}

const event = (type: string, rest: object = {}) => `event: ${type}\ndata: ${JSON.stringify({ type, ...rest })}\n\n`

/** One string for each event, so a test can stop or break the stream anywhere. */
export function eventsOf({ text = [], look = [], stop = look.length ? 'tool_use' : 'end_turn' }: Reply): string[] {
  const blocks: [object, object[]][] = [
    [{ type: 'thinking', thinking: '', signature: '' }, [{ type: 'signature_delta', signature: 'signed-by-claude' }]],
  ]
  if (text.length) blocks.push([{ type: 'text', text: '' }, text.map((piece) => ({ type: 'text_delta', text: piece }))])
  look.forEach(([name, input], i) =>
    blocks.push([
      { type: 'tool_use', id: `toolu_${i}`, name, input: {} },
      [{ type: 'input_json_delta', partial_json: JSON.stringify(input) }],
    ]),
  )
  const usage = { input_tokens: 1200, cache_read_input_tokens: 900, cache_creation_input_tokens: 0, output_tokens: 1 }
  const message = { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [], stop_reason: null, stop_sequence: null, usage }
  return [
    event('message_start', { message }),
    ...blocks.flatMap(([content_block, deltas], index) => [
      event('content_block_start', { index, content_block }),
      ...deltas.map((delta) => event('content_block_delta', { index, delta })),
      event('content_block_stop', { index }),
    ]),
    ...(stop === null ? [] : [event('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 80 } }), event('message_stop')]),
  ]
}

export const errorEvent = (type: string, message: string) => event('error', { error: { type, message } })

export function streamOf(events: Iterable<string> | AsyncIterable<string>): Response {
  const all = (async function* () {
    yield* events
  })()
  const body = new ReadableStream<string>({
    async pull(controller) {
      const { done, value } = await all.next()
      if (done) controller.close()
      else controller.enqueue(value)
    },
  }).pipeThrough(new TextEncoderStream())
  return new Response(body, { headers: { 'content-type': 'text/event-stream', 'request-id': 'req_1' } })
}

/** A reply that comes all at once. */
export const messageOf = (text: string, stop_reason = 'end_turn') => ({
  id: 'msg_1',
  type: 'message',
  role: 'assistant',
  model: 'claude-haiku-5-5',
  content: [{ type: 'thinking', thinking: '', signature: 'signed-by-claude' }, { type: 'text', text }],
  stop_reason,
  stop_sequence: null,
  usage: { input_tokens: 1200, cache_read_input_tokens: 900, cache_creation_input_tokens: 0, output_tokens: 800 },
})
