// Gets the live database ready: creates or updates its tables, then loads our competitions.
// `npm run release` runs it at every deploy, before the new API goes out. Alone: npm run db:live
// Sign in to AWS first, never as root, and fill in the three DB_ values from .env.example.
import { migrateAurora } from '../api/src/db/client'
import { openLiveDb } from '../api/src/dev/live'
import { seedCompetitions } from '../api/src/modules/competitions/seed'
import { main } from '../infra/aws'

await main(async () => {
  const db = await openLiveDb()
  await migrateAurora(db)
  await seedCompetitions(db)
  console.log('The live database is ready.')
})
