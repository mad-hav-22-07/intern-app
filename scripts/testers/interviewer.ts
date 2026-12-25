import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import type { Page } from 'playwright-core'
import {
  hintInput,
  INTERVIEWS_A_DAY,
  interviewSoFar,
  interviewStart,
  type InterviewErrorCode,
  type InterviewEvent,
  type InterviewReview,
} from '../../shared/contracts/interviews'
import { ROUNDS } from '../../src/data/interviews'

/** Words in an answer that bring one kind of failure, before or after the reply has begun. */
const FAILURES: Record<string, { code: InterviewErrorCode; message: string; after?: string }> = {
  '[busy]': { code: 'interview_busy', message: 'The interviewer is busy right now. Wait a minute, then send your answer again.' },
  '[halfway]': { code: 'interview_halfway', message: 'The interviewer’s reply broke off. Send your answer again. It doesn’t count as a turn.', after: 'Your four tries are' },
  '[declined]': { code: 'interview_declined', message: 'The interviewer can’t reply to what is written here. Change your answer, then send it.' },
  '[spent]': { code: 'interview_spent', message: 'The interviewer has used up its credits, so it stops until they are renewed. You can still take the round with its fixed questions.' },
}

type Open = { questions: string[]; at: number; followUp: number; counted: boolean; over: boolean }

/**
 * Stands in for our own `/interviews` routes, by the rules in shared/contracts/interviews.ts. It follows up once on
 * every answer that doesn't say [enough], then moves on.
 */
export async function openInterviewer({ pause = 400 } = {}) {
  const open = new Map<string, Open>()
  const state = { on: true, left: INTERVIEWS_A_DAY, failReviews: 0 }

  const server = createServer(async (request, response) => {
    const body = Buffer.concat(await request.toArray()).toString()
    const input: unknown = body ? JSON.parse(body) : null
    const [, id, step] = request.url!.replace('/api/interviews', '').split('/')
    const reply = (status: number, json: object) =>
      response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(json))
    const refuse = (status: number, code: InterviewErrorCode, message: string) => reply(status, { error: { code, message } })

    if (request.method === 'GET') return reply(200, { on: state.on, interviewsLeftToday: state.left })
    if (!id) {
      const { roundId } = interviewStart.parse(input)
      const questions = Object.values(ROUNDS).flat().find((r) => r.id === roundId)?.script.map(({ q }) => q) ?? [
        'Pick one project from your resume and tell me its name first. Which single decision in this project changed the outcome most?',
        'Which part of this project did you not build yourself?',
        'What broke first when real people used it?',
        'How did you know that it worked?',
        'Tell me about a time your team disagreed.',
      ]
      const interviewId = randomUUID()
      open.set(interviewId, { questions, at: 0, followUp: 0, counted: false, over: false })
      return reply(200, { interviewId, opening: questions[0], questions: questions.length })
    }

    const mine = open.get(id)
    if (!mine) return refuse(404, 'not_found', 'We don’t have this interview any more.')
    if (!mine.counted) {
      mine.counted = true
      state.left--
    }
    await wait(pause)
    if (step === 'hint') {
      hintInput.parse(input)
      return reply(200, { hint: 'Think about what you still need after the first step, and what a failure there costs you.' })
    }
    const { exchanges } = interviewSoFar.parse(input)
    if (step === 'review') {
      if (state.failReviews-- > 0) return refuse(503, 'interview_busy', 'The interviewer is busy right now. Wait a minute, then ask for your review again.')
      mine.over = true
      const count = Math.min(mine.at + 1, Math.ceil(exchanges.length / 2))
      const review: InterviewReview = {
        standing: 'You saw the step that everything rests on, but never turned it into an equation, so your numbers were guesses.',
        questions: mine.questions.slice(0, count).map((text, i) => ({
          question: i + 1,
          text,
          state: i === 0 ? 'needs work' : i === 1 ? 'missing' : 'good',
          problems:
            i > 1
              ? []
              : [
                  {
                    quote: exchanges[0].answer.slice(0, 90),
                    wrong: 'This counts tries as if each were one step long.',
                    why: 'Mixing up what is being counted is the first thing an interviewer checks here.',
                    fix: 'Name what you start from, write what one step does to it, and solve that for the expected number.',
                  },
                  {
                    quote: null,
                    wrong: 'You never checked the result against a small case.',
                    why: 'An interviewer wants to see you catch your own slip.',
                    fix: 'Work out the shortest case by hand and say whether your formula gives the same.',
                  },
                ],
          goodAnswer: 'A name for what you start from, one equation for each state you can be in, and the number they give.',
        })),
        works: [{ question: 1, quote: exchanges[0].answer.slice(0, 40), why: 'It is the fact the whole solution rests on.' }],
        next: 'Practise by naming the states and writing one equation for each before you give a number.',
      }
      return reply(200, review)
    }

    response.writeHead(200, { 'content-type': 'application/x-ndjson' })
    const send = (event: InterviewEvent) => response.write(`${JSON.stringify(event)}\n`)
    async function say(text: string) {
      for (const piece of text.split(/(?<= )/)) {
        send({ type: 'text', text: piece })
        await wait(pause / 10)
      }
    }
    const { answer } = exchanges.at(-1)!
    const failure = Object.entries(FAILURES).find(([words]) => answer.includes(words))?.[1]
    if (failure) {
      if (failure.after) await say(failure.after)
      send({ type: 'failed', code: failure.code, message: failure.message })
      return void response.end()
    }
    if (!mine.followUp && !answer.includes('[enough]')) {
      mine.followUp = 1
      await say('You said that as if it were settled. What happens to your number if the first step fails?')
    } else {
      mine.at++
      mine.followUp = 0
      mine.over = mine.at === mine.questions.length
      await say(mine.over ? 'That’s all my questions. Your review is next.' : `Let’s go on. ${mine.questions[mine.at]}`)
    }
    send({ type: 'done', next: mine.over ? null : { question: mine.at + 1, followUp: mine.followUp } })
    response.end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo

  return {
    /** What the next request finds. */
    state,
    /** Makes everything this page asks about interviews come here. */
    answer: (page: Page) =>
      page.route(/\/api\/interviews(\/|$)/, (route) =>
        route.continue({ url: `http://127.0.0.1:${port}${new URL(route.request().url()).pathname}` }),
      ),
    close: () => void server.close(),
  }
}
