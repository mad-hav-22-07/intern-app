// Makes a student an admin in this laptop's database: npm run make-admin -- me23b000
// Stop `npm run dev` first, because only one program can use the database at a time.
// Add --live for the live site. That needs the same setup as `npm run db:live`.
import { eq } from 'drizzle-orm'
import { openLocalDb } from '../api/src/db/client'
import { users } from '../api/src/db/schema'
import { openLiveDb } from '../api/src/dev/live'
import { runningApiPort } from '../api/src/dev/running'
import { main, Stop } from '../infra/aws'

await main(async () => {
  const rollNo = process.argv[2]?.toUpperCase()
  if (!rollNo) throw new Stop('Give a roll number: npm run make-admin -- me23b000')

  const isLive = process.argv.includes('--live')
  if (!isLive && (await runningApiPort())) throw new Stop('Stop npm run dev first, then try again.')

  const db = isLive ? await openLiveDb() : (await openLocalDb('.data/postgres')).db
  const [user] = await db
    .update(users)
    .set({ isAdmin: true, updatedAt: new Date() })
    .where(eq(users.rollNo, rollNo))
    .returning({ rollNo: users.rollNo })
  if (!user) throw new Stop(`${rollNo} has never signed in here. Sign in once, then try again.`)
  console.log(`${user.rollNo} is now an admin.`)
})
process.exit()
