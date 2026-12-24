// Makes a student an admin in this laptop's database: npm run make-admin -- me23b042
// Stop `npm run dev` first, because only one program can use the database at a time.
// Add --live for the live site. That needs the same setup as `npm run db:live`.
import { eq } from 'drizzle-orm'
import { liveDb } from '../api/src/config'
import { openLocalDb } from '../api/src/db/client'
import { runningApiPort } from '../api/src/dev/running'
import { users } from '../api/src/db/schema'

const rollNo = process.argv[2]?.toUpperCase()
if (!rollNo) throw new Error('Give a roll number: npm run make-admin -- me23b042')

const isLive = process.argv.includes('--live')
if (!isLive && (await runningApiPort())) throw new Error('Stop npm run dev first, then try again.')

const db = isLive ? await liveDb() : (await openLocalDb('.data/postgres')).db
const [user] = await db
  .update(users)
  .set({ isAdmin: true, updatedAt: new Date() })
  .where(eq(users.rollNo, rollNo))
  .returning({ rollNo: users.rollNo })
console.log(user ? `${user.rollNo} is now an admin.` : `${rollNo} has never signed in here. Sign in once, then try again.`)
process.exit(user ? 0 : 1)
