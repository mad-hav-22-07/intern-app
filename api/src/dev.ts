import { buildApp } from './app'
import { localServices } from './config'
import { loadBluebook } from './modules/bluebook/seed'

const services = await localServices()
await loadBluebook(services.db)
const app = await buildApp(services, true)
await app.listen({ port: Number(process.env.API_PORT ?? 8787), host: '127.0.0.1' })
