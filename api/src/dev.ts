import { buildApp } from './app'
import { localServices } from './config'
import { loadBluebook } from './modules/bluebook/seed'
import { seedCompetitions } from './modules/competitions/seed'

const services = await localServices()
await loadBluebook(services.db)
await seedCompetitions(services.db)
const app = await buildApp(services, true)
await app.listen({ port: Number(process.env.API_PORT ?? 8787), host: '127.0.0.1' })
