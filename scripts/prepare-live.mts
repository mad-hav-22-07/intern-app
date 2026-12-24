// Gets the live database ready: creates or updates its tables, then loads our competitions.
// Run it at every deploy, before the new API goes out: npm run db:live
// It needs AWS credentials for `internapp-admin` and the three DB_ values from .env.example.
import { liveDb } from '../api/src/config'
import { migrateAurora } from '../api/src/db/client'
import { seedCompetitions } from '../api/src/modules/competitions/seed'

const db = await liveDb()
await migrateAurora(db)
await seedCompetitions(db)
console.log('The live database is ready.')
