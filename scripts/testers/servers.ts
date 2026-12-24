import { cp } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { build, preview } from 'vite'
import { buildApp } from '../../api/src/app'
import { openLocalDb, type Db } from '../../api/src/db/client'
import { openStandIn } from '../../api/src/dev/cognito'
import { loadBluebook } from '../../api/src/modules/bluebook/seed'
import { seedCompetitions } from '../../api/src/modules/competitions/seed'
import { CONTENT_SECURITY_POLICY } from '../../infra/content-security-policy'
import { addTesters } from './people'

const HOST = '127.0.0.1'

/** Builds the site once, with the laptop sign-in that `npm run dev` has. */
export async function buildSite(folder: string) {
  // Settings for the live site must not reach this copy, from here or from .env.local.
  for (const name of Object.keys(process.env)) if (name.startsWith('VITE_')) delete process.env[name]
  process.env.NODE_ENV = 'development'
  await build({
    mode: 'development',
    logLevel: 'error',
    envDir: folder,
    build: { outDir: join(folder, 'site'), emptyOutDir: true },
  })
}

/** Makes the database that every feature starts from. */
export async function makeDatabase(folder: string) {
  // Without these two the Blue Book has no Claude key, so no run spends API credits.
  delete process.env.ANTHROPIC_API_KEY
  delete process.env.CLAUDE_KEY_SECRET_ARN
  const { db, close } = await openLocalDb(join(folder, 'database'))
  await loadBluebook(db)
  await seedCompetitions(db)
  await addTesters(db)
  await close()
}

export type Servers = {
  /** Where the site is. */
  site: string
  api: string
  db: Db
  /** Errors the API logged. A student only sees "Something broke on our side". */
  apiErrors: string[]
  close: () => Promise<void>
}

/** A site and API of its own for one feature, so features running side by side can't disturb each other. */
export async function startServers(folder: string, name: string): Promise<Servers> {
  const mine = join(folder, name)
  await cp(join(folder, 'database'), join(mine, 'database'), { recursive: true })
  const database = await openLocalDb(join(mine, 'database'))
  const standIn = openStandIn(join(mine, 'cognito.json'), () => undefined)

  const apiErrors: string[] = []
  const write = (line: string) => {
    const { level, err } = JSON.parse(line)
    if (level >= 50) apiErrors.push(err?.message ?? line)
  }
  const app = await buildApp({ db: database.db, verify: standIn.verify }, { write })
  await app.register(standIn.routes)
  const api = await app.listen({ port: 0, host: HOST })

  const web = await preview({
    configFile: false,
    logLevel: 'error',
    build: { outDir: join(folder, 'site') },
    preview: {
      host: HOST,
      port: 0,
      proxy: { '/api': api },
      headers: { 'content-security-policy': CONTENT_SECURITY_POLICY },
    },
  })
  const { port } = web.httpServer.address() as AddressInfo

  return {
    site: `http://${HOST}:${port}`,
    api,
    db: database.db,
    apiErrors,
    async close() {
      await web.close()
      await app.close()
      await database.close()
    },
  }
}
