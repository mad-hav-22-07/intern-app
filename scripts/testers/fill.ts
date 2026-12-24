// Puts the four testers and their activity into this laptop's own database: npm run testers
// Stop `npm run dev` first, because only one program can use the database at a time.
import { mkdirSync } from 'node:fs'
import { openLocalDb } from '../../api/src/db/client'
import { addTesters, TESTERS, type TesterName } from './people'

const LIVE_SETTINGS = ['DB_NAME', 'DB_CLUSTER_ARN', 'DB_SECRET_ARN', 'AWS_LAMBDA_FUNCTION_NAME']

const TO_SEE: Record<TesterName, string> = {
  asha: 'Friends: Chitra is waiting to be accepted, Bala has a 2-day streak, and Asha won their last challenge.',
  bala: 'Forum: his question has an answer from Asha. Tick anything, and Asha sees his streak go up to 3.',
  chitra: 'Profile: her streak is 0, because she missed yesterday. The anonymous forum post is hers.',
  divya: 'Admin: one reported post is waiting, and it must not say who wrote it. People shows how many are active.',
}

function refuse(reason: string): never {
  console.error(`${reason}\nNothing was changed.`)
  process.exit(1)
}

if (process.argv.length > 2) refuse("This takes no options. It only fills this laptop's own database.")
const live = LIVE_SETTINGS.find((name) => process.env[name])
if (live) refuse(`${live} is set, here or in .env.local, so this could be meant for the live site. Empty it and try again.`)
const port = process.env.API_PORT ?? 8787
if (await fetch(`http://127.0.0.1:${port}/api/health`).then(() => true, () => false)) {
  refuse(`The API is running on port ${port}. Stop npm run dev, then try again.`)
}

mkdirSync('.data', { recursive: true })
const { db, close } = await openLocalDb('.data/postgres')
await addTesters(db)
await close()

console.log(`The four testers are in this laptop's database, as they were at the start.
Run npm run dev, open http://localhost:5173 and sign in with a roll number and no password.
To be two of them at once, use a private window.
`)
for (const [who, { roll, name }] of Object.entries(TESTERS)) {
  console.log(`  ${roll}  ${name}\n            ${TO_SEE[who as TesterName]}`)
}
process.exit(0)
