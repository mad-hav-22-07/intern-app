import { createHash } from 'node:crypto'
import { profileUpdate } from '@shared/contracts/me'
import { FetchError, WaitPeriodNotYetEndedJwkError } from 'aws-jwt-verify/error'
import { eq } from 'drizzle-orm'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { Db } from './db/client'
import { users } from './db/schema'
import { AppError, forbidden } from './errors'

const INSTITUTE_DOMAIN = '@smail.iitm.ac.in'
const ROLL = '[a-z]{2}\\d{2}[a-z]\\d{3}'
/** Mail to `me23b000+1@` also reaches `me23b000@`, so a looser pattern lets one student open many accounts. */
const STUDENT_EMAIL = new RegExp(`^${ROLL}${INSTITUTE_DOMAIN.replaceAll('.', '\\.')}$`)
const DEV_TOKEN = new RegExp(`^dev\\.(${ROLL})$`)

export type Identity = { id: string; email: string; name?: string }
export type VerifyToken = (token: string) => Promise<Identity>
export type User = typeof users.$inferSelect

declare module 'fastify' {
  interface FastifyRequest {
    user: User
  }
}

/** Accepts `dev.me23b000` as that student. `config.ts` refuses it on Lambda. */
export const verifyDevToken: VerifyToken = async (token) => {
  const roll = DEV_TOKEN.exec(token.toLowerCase())?.[1]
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
  // Anyone can call Cognito's sign-up without our form, so its name gets the same check as an edit.
  const name = profileUpdate.shape.name.safeParse(who.name).data ?? rollNo
  await db
    .insert(users)
    .values({ id: who.id, email: who.email, rollNo, name })
    .onConflictDoNothing()
  const [created] = await db.select().from(users).where(eq(users.id, who.id))
  if (!created) throw new AppError(409, 'roll_taken', `An account already exists for ${rollNo}.`)
  return created
}

const ADMIN_MEMORY_MS = 10 * 60_000

/**
 * Finds the student like `findOrCreateUser`, but asks the database about an admin only every ten
 * minutes. Only for pages without personal data that must work while the database sleeps or is down.
 */
export function rememberAdmins(): typeof findOrCreateUser {
  const admins = new Map<string, { user: User; until: number }>()
  return async (db, who) => {
    const known = admins.get(who.id)
    if (known && known.until > Date.now()) return known.user
    const user = await findOrCreateUser(db, who)
    if (user.isAdmin) admins.set(who.id, { user, until: Date.now() + ADMIN_MEMORY_MS })
    return user
  }
}

/** Every route registered inside this scope needs a valid login. */
export function requireLogin(app: FastifyInstance, db: Db, verify: VerifyToken, findUser = findOrCreateUser) {
  app.decorateRequest('user', null as unknown as User)
  app.addHook('onRequest', async (request) => {
    // On AWS `authorization` holds CloudFront's own signature, so the site sends the login as `x-login`.
    const login = request.headers['x-login'] ?? request.headers.authorization
    const token = /^Bearer (.+)$/.exec(String(login))?.[1]
    const signedOut = new AppError(401, 'signed_out', 'Sign in to continue.')
    if (!token) throw signedOut
    const who = await verify(token).catch((error) => {
      // Cognito's keys couldn't be fetched, so the login may be fine. A 401 would sign the student out.
      if (error instanceof FetchError || error instanceof WaitPeriodNotYetEndedJwkError) {
        request.log.error(error)
        throw new AppError(503, 'sign_in_unavailable', "Sign-in can't be checked right now. Try again in a few seconds.")
      }
      throw signedOut
    })
    if (!STUDENT_EMAIL.test(who.email)) {
      throw forbidden(`Use your institute address, like me23b000${INSTITUTE_DOMAIN}.`)
    }
    request.user = await findUser(db, who)
  })
}

export async function requireAdmin(request: FastifyRequest) {
  if (!request.user.isAdmin) throw forbidden('Only admins can do this.')
}
