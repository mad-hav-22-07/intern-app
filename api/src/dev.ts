import { buildApp } from './app'
import { localServices } from './config'
import { openStandIn } from './dev/cognito'
import { loadBluebook } from './modules/bluebook/seed'
import { seedCompetitions } from './modules/competitions/seed'

const services = await localServices()
await loadBluebook(services.db)
await seedCompetitions(services.db)
const standIn = openStandIn('.data/cognito.json')
const app = await buildApp({ ...services, verify: standIn.verify }, true)
await app.register(standIn.routes)
await app.listen({ port: Number(process.env.API_PORT ?? 8787), host: '127.0.0.1' })
