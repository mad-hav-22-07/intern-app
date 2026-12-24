// Asks Claude ten questions through the API's own code, and prints each answer with what it used:
// npm run try:bluebook
// It needs ANTHROPIC_API_KEY in .env.local, and spends about half a US cent of that account's API credits.
import { randomUUID } from 'node:crypto'
import { openLocalDb } from '../api/src/db/client'
import { users } from '../api/src/db/schema'
import { connectClaude, type AskClaude, type Tokens } from '../api/src/modules/bluebook/claude'
import { loadBluebook } from '../api/src/modules/bluebook/seed'
import { answerQuestion } from '../api/src/modules/bluebook/service'

const QUESTIONS = [
  'what does optiver ask in the interview',
  'how many rounds does jane street have',
  'how to prepare for bcg case interviews',
  'is leetcode enough for google',
  'which companies ask sql in the test',
  'does quadeye give a ppo',
  'amex data science vs amex software',
  'solar company in chennai',
  'nvidia asic what to prepare',
  // The book says nothing about this, so the right answer says so and names no source.
  'what is the dress code for the goldman sachs interview',
]
// Claude Haiku 5.5, in US dollars per million tokens, for requests of up to 100,000 tokens.
const PRICE = { input: 0.1, output: 0.5 }

const claude = connectClaude()
if (!claude) throw new Error('Put ANTHROPIC_API_KEY in .env.local first. infra/README.md says how to make a key.')

const { db, close } = await openLocalDb()
await loadBluebook(db)
const id = randomUUID()
await db.insert(users).values({ id, email: 'nobody', rollNo: 'nobody', name: 'nobody' })

const used: Tokens = { input: 0, output: 0 }
let failed = 0
for (const question of QUESTIONS) {
  console.log(`\n${question}`)
  let tokens: Tokens | undefined
  const asked: AskClaude = async (...sent) => {
    const answer = await claude(...sent)
    tokens = answer.tokens
    return answer
  }
  const log = { info: () => undefined, error: (_details: object, reason: string) => console.log(`  ${reason}`) }
  const result = await answerQuestion(db, id, { question }, asked, Infinity, log)
  if (!tokens) {
    failed++
    continue
  }
  used.input += tokens.input
  used.output += tokens.output
  console.log(`  ${result.answer}`)
  console.log(`  Sources: ${result.sources.map((s) => `${s.name}, ${s.role} (${s.edition})`).join('; ') || 'none'}`)
  console.log(`  Tokens: ${tokens.input} in, ${tokens.output} out`)
}
await close()

const cost = (used.input * PRICE.input + used.output * PRICE.output) / 1e6
console.log(`\n${QUESTIONS.length - failed} of ${QUESTIONS.length} answered. ${used.input} tokens in and ${used.output} out, about $${cost.toFixed(4)}.`)
process.exit(failed ? 1 : 0)
