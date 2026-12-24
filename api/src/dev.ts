import { buildApp } from './app'
import { localServices } from './config'

const app = await buildApp(await localServices(), true)
await app.listen({ port: Number(process.env.API_PORT ?? 8787), host: '127.0.0.1' })
