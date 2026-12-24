import type { InjectOptions } from 'fastify'
import { buildApp } from '../src/app'
import { verifyDevToken } from '../src/auth'
import { openLocalDb } from '../src/db/client'

/** A fresh API with its own empty in-memory Postgres. */
export async function createTestApp() {
  const { db, close } = await openLocalDb()
  const app = await buildApp({ db, verify: verifyDevToken })

  /** Send a request as one student: `as('me23b000')('GET', '/api/me')`. */
  const as =
    (roll: string) =>
    async (method: InjectOptions['method'], url: string, payload?: object) => {
      const res = await app.inject({
        method,
        url,
        payload,
        headers: { authorization: `Bearer dev.${roll}` },
      })
      return { status: res.statusCode, body: res.body ? res.json() : null }
    }

  return {
    app,
    db,
    as,
    close: async () => {
      await app.close()
      await close()
    },
  }
}
