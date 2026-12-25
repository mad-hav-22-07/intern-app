import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import { eventsOf, messageOf, type Reply } from '../../api/test/claude'
import { feedbackOn } from './caseFeedback'
import { interviewLine, interviewReviewOn, isInterview } from './interviews'

type Block = { type: string; content?: string }
type Asked = { messages: { role: string; content: string | Block[] }[]; stream?: boolean }

/** Looks up what a real question like it would need, then says only what came back, so a wrong lookup shows. */
function replyTo({ messages }: Asked): Reply {
  const { content } = messages.at(-1)!
  if (typeof content === 'string') {
    if (content.includes('mechanical')) return { look: [['blue_book_numbers', { about: 'count', roles: ['quant'], branch: 'ME' }]] }
    return { look: [['search_blue_book', { query: content }]] }
  }
  const found = content.map((block) => block.content ?? '').join('\n')
  const entry = found.split('\n').find((line) => line.startsWith('{'))
  if (!entry) return { text: found.split(/(?<= )/) }
  const { company, season, rounds } = JSON.parse(entry) as { company: string; season: string; rounds: string[] }
  const words = `In ${season}, **${company}** had these rounds:\n\n${rounds.map((round) => `- ${round}`).join('\n')}\n\nPractise the first one against the clock.`
  return { text: words.split(/(?<= )/) }
}

/** Stands in for Claude, so the assistant, the feedback on cases and the interviews can be used without a key or any cost. Gives the settings that lead to it. */
export async function openClaude() {
  const server = createServer(async (request, response) => {
    const asked = JSON.parse(Buffer.concat(await request.toArray()).toString()) as Asked
    const text = asked.messages[0].content as string
    const inInterview = isInterview(text)
    const line = inInterview && asked.stream ? interviewLine(text) : null
    const whole = line ? line.refused : asked.stream ? null : inInterview ? interviewReviewOn(text) : feedbackOn(text)
    if (whole) {
      await wait(whole.wait)
      response.writeHead(whole.status ?? 200, { 'content-type': 'application/json' }).end(JSON.stringify(whole.body))
      return
    }
    response.writeHead(200, { 'content-type': 'text/event-stream' })
    let first = true
    for (const event of eventsOf(line?.reply ?? replyTo(asked))) {
      if (event.includes('text_delta')) {
        // Long enough for a check to see what stands there before the first word, and between two.
        await wait(first ? (line?.wait ?? 500) : 20)
        first = false
      }
      response.write(event)
    }
    response.end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    ANTHROPIC_API_KEY: 'stand-in',
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
  }
}
