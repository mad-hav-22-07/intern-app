import { createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { Db } from './db/client'
import { users } from './db/schema'
import { AppError, forbidden } from './errors'

const INSTITUTE_DOMAIN = '@smail.iitm.ac.in'

export type Identity = { id: string; email: string; name?: string }
export type VerifyToken = (token: string) => Promise<Identity>
export type User = typeof users.$inferSelect

declare module 'fastify' {
  interface FastifyRequest {
    user: User
  }
}

/** Accepts `dev.me23b042` as that student. `config.ts` refuses it on Lambda. */
export const verifyDevToken: VerifyToken = async (token) => {
  const roll = /^dev\.([a-z]{2}\d{2}[a-z]\d{3})$/.exec(token.toLowerCase())?.[1]
  if (!roll) throw new Error('not a dev token')
  const hash = createHash('sha256').update(roll).digest('hex')
  const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`
  return { id, email: `${roll}${INSTITUTE_DOMAIN}` }
}

export async function cognitoVerifier(userPoolId: string, clientId: string): Promise<VerifyToken> {
  const { CognitoJwtVerifier } = await import('aws-jwt-verify')
  const verifier = CognitoJwtVerifier.create({ userPoolId, clientId, tokenUse: 'id' })
  return async (token) => {
    const claims = await verifier.verify(token)
    if (claims.email_verified !== true) throw new Error('email not verified')
    return {
      id: claims.sub,
      email: String(claims.email).toLowerCase(),
      name: typeof claims.name === 'string' ? claims.name : undefined,
    }
  }
}

async function findOrCreateUser(db: Db, who: Identity): Promise<User> {
  const [existing] = await db.select().from(users).where(eq(users.id, who.id))
  if (existing) return existing

  const rollNo = who.email.split('@')[0].toUpperCase()
  await db
    .insert(users)
    .values({ id: who.id, email: who.email, rollNo, name: who.name?.trim() || rollNo })
    .onConflictDoNothing()
  const [created] = await db.select().from(users).where(eq(users.id, who.id))
  if (!created) throw new AppError(409, 'roll_taken', `An account already exists for ${rollNo}.`)
  return created
}

/** Every route registered inside this scope needs a valid login. */
export function requireLogin(app: FastifyInstance, db: Db, verify: VerifyToken) {
  app.decorateRequest('user', null as unknown as User)
  app.addHook('onRequest', async (request) => {
    const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1]
    const signedOut = new AppError(401, 'signed_out', 'Sign in to continue.')
    if (!token) throw signedOut
    const who = await verify(token).catch(() => {
      throw signedOut
    })
    if (!who.email.endsWith(INSTITUTE_DOMAIN)) {
      throw forbidden(`Accounts are limited to ${INSTITUTE_DOMAIN} addresses.`)
    }
    request.user = await findOrCreateUser(db, who)
  })
}

export async function requireAdmin(request: FastifyRequest) {
  if (!request.user.isAdmin) throw forbidden('Only admins can do this.')
}
