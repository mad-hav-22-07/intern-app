import { randomInt, randomUUID, scryptSync } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { verifyDevToken, type VerifyToken } from '../auth'

/*
 * Stands in for Cognito on a laptop, so sign-up can be built and tested without AWS. It answers the few
 * actions `src/lib/cognito.ts` sends, the way a pool with the settings in `.env.example` would.
 * Only `dev.ts` may load it. `api/test/build.test.ts` fails if any of it reaches a build.
 */

const HOUR = 3600
const MAX_WRONG_CODES = 5

type Account = {
  sub: string
  email: string
  name?: string
  password: string
  confirmed: boolean
  code?: { value: string; purpose: 'sign-up' | 'reset'; expires: number; wrong: number }
}
type Store = { accounts: Record<string, Account>; logins: Record<string, string> }

class Refused extends Error {
  constructor(
    readonly type: string,
    message: string,
  ) {
    super(message)
  }
}
const wrongLogin = () => new Refused('NotAuthorizedException', 'Incorrect username or password.')

const now = () => Math.floor(Date.now() / 1000)

function hashed(password: string, salt: string = randomUUID()) {
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`
}
const matches = (password: string, saved: string) => hashed(password, saved.split(':')[0]) === saved

const claimsSchema = z.object({
  sub: z.string(),
  username: z.string(),
  email: z.string(),
  name: z.string().optional(),
  exp: z.number(),
})

// Not signed: on a laptop `dev.<roll>` already lets anyone in as anyone.
function readToken(token: string) {
  const claims = claimsSchema.parse(JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()))
  if (claims.exp < now()) throw new Refused('NotAuthorizedException', 'Access Token has expired')
  return claims
}

const text = z.string().min(1).max(256)
const attributes = z.array(z.object({ Name: text, Value: z.string().max(2048) }))

export function openStandIn(file: string, log = console.log): {
  routes: (app: FastifyInstance) => Promise<void>
  verify: VerifyToken
} {
  const store: Store = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { accounts: {}, logins: {} }
  const save = () => writeFileSync(file, JSON.stringify(store, null, 2))

  /** By username, or by email once that is confirmed. */
  function find(id: string): string | undefined {
    if (store.accounts[id]) return id
    return Object.keys(store.accounts).find((u) => store.accounts[u].confirmed && store.accounts[u].email === id)
  }

  function checkPolicy(password: string) {
    if (password.length < 10 || !/\d/.test(password)) {
      throw new Refused('InvalidPasswordException', 'Password did not conform with policy')
    }
  }

  function sendCode(account: Account, purpose: 'sign-up' | 'reset') {
    const value = String(randomInt(1_000_000)).padStart(6, '0')
    account.code = { value, purpose, expires: now() + (purpose === 'sign-up' ? 24 : 1) * HOUR, wrong: 0 }
    log(`\n  ${purpose} code for ${account.email}: ${value}\n`)
    return { DevCode: value }
  }

  function useCode(account: Account | undefined, purpose: 'sign-up' | 'reset', typed: string) {
    const code = account?.code
    if (!account || code?.purpose !== purpose || code.expires < now()) {
      throw new Refused('ExpiredCodeException', 'Invalid code provided, please request a code again.')
    }
    if (code.wrong >= MAX_WRONG_CODES) {
      throw new Refused('LimitExceededException', 'Attempt limit exceeded, please try after some time.')
    }
    if (code.value !== typed) {
      code.wrong++
      throw new Refused('CodeMismatchException', 'Invalid verification code provided, please try again.')
    }
    delete account.code
  }

  function tokensFor(username: string) {
    const { sub, email, name } = store.accounts[username]
    const claims = { sub, username, email, name, iat: now(), exp: now() + HOUR }
    const token = `dev.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.dev`
    return { IdToken: token, AccessToken: token }
  }

  const actions: Record<string, (body: unknown) => object | Promise<object>> = {
    async SignUp(body) {
      const { Username, Password, UserAttributes } = z
        .object({ Username: text, Password: text, UserAttributes: attributes })
        .parse(body)
      if (store.accounts[Username]) throw new Refused('UsernameExistsException', 'User already exists')
      checkPolicy(Password)
      const email = (UserAttributes.find((a) => a.Name === 'email')?.Value ?? '').toLowerCase()
      // The same id as signing in with only the roll number, so both open the same profile.
      const sub = await verifyDevToken(`dev.${email.split('@')[0]}`).then((who) => who.id, () => randomUUID())
      const account: Account = { sub, email, password: hashed(Password), confirmed: false }
      store.accounts[Username] = account
      return sendCode(account, 'sign-up')
    },

    ResendConfirmationCode(body) {
      const { Username } = z.object({ Username: text }).parse(body)
      const account = store.accounts[Username]
      if (!account) return {}
      if (account.confirmed) throw new Refused('InvalidParameterException', 'User is already confirmed.')
      return sendCode(account, 'sign-up')
    },

    ConfirmSignUp(body) {
      const { Username, ConfirmationCode } = z.object({ Username: text, ConfirmationCode: text }).parse(body)
      const account = store.accounts[Username]
      if (account?.confirmed) {
        throw new Refused('NotAuthorizedException', 'User cannot be confirmed. Current status is CONFIRMED')
      }
      useCode(account, 'sign-up', ConfirmationCode)
      if (find(account.email)) {
        throw new Refused('AliasExistsException', 'An account with the email already exists.')
      }
      account.confirmed = true
      return {}
    },

    InitiateAuth(body) {
      const { AuthFlow, AuthParameters } = z
        .object({ AuthFlow: text, AuthParameters: z.record(z.string(), text) })
        .parse(body)
      if (AuthFlow === 'REFRESH_TOKEN_AUTH') {
        const username = store.logins[AuthParameters.REFRESH_TOKEN]
        if (!username) throw new Refused('NotAuthorizedException', 'Refresh Token has been revoked')
        return { AuthenticationResult: tokensFor(username) }
      }
      const username = find((AuthParameters.USERNAME ?? '').toLowerCase())
      if (!username || !matches(AuthParameters.PASSWORD ?? '', store.accounts[username].password)) throw wrongLogin()
      if (!store.accounts[username].confirmed) {
        throw new Refused('UserNotConfirmedException', 'User is not confirmed.')
      }
      const RefreshToken = randomUUID()
      store.logins[RefreshToken] = username
      return { AuthenticationResult: { ...tokensFor(username), RefreshToken } }
    },

    UpdateUserAttributes(body) {
      const { AccessToken, UserAttributes } = z.object({ AccessToken: z.string(), UserAttributes: attributes }).parse(body)
      const account = store.accounts[readToken(AccessToken).username]
      for (const { Name, Value } of UserAttributes) if (Name === 'name') account.name = Value
      return {}
    },

    ChangePassword(body) {
      const { AccessToken, PreviousPassword, ProposedPassword } = z
        .object({ AccessToken: z.string(), PreviousPassword: text, ProposedPassword: text })
        .parse(body)
      const account = store.accounts[readToken(AccessToken).username]
      if (!matches(PreviousPassword, account.password)) throw wrongLogin()
      checkPolicy(ProposedPassword)
      account.password = hashed(ProposedPassword)
      return {}
    },

    ForgotPassword(body) {
      const { Username } = z.object({ Username: text }).parse(body)
      const username = find(Username)
      if (username) return sendCode(store.accounts[username], 'reset')
      log(`\n  No account for ${Username} on this laptop, so there is no reset code.\n`)
      return {}
    },

    ConfirmForgotPassword(body) {
      const { Username, ConfirmationCode, Password } = z
        .object({ Username: text, ConfirmationCode: text, Password: text })
        .parse(body)
      const username = find(Username)
      const account = username ? store.accounts[username] : undefined
      checkPolicy(Password)
      useCode(account, 'reset', ConfirmationCode)
      account!.password = hashed(Password)
      return {}
    },

    RevokeToken(body) {
      delete store.logins[z.object({ Token: text }).parse(body).Token]
      return {}
    },
  }

  return {
    async routes(app) {
      app.addContentTypeParser('application/x-amz-json-1.1', { parseAs: 'string' }, app.getDefaultJsonParser('error', 'error'))
      app.post('/api/dev/cognito', async (request, reply) => {
        const name = String(request.headers['x-amz-target']).replace('AWSCognitoIdentityProviderService.', '')
        try {
          if (!Object.hasOwn(actions, name)) throw new Refused('UnknownOperationException', name)
          return await actions[name](request.body)
        } catch (error) {
          if (error instanceof Refused) return reply.code(400).send({ __type: error.type, message: error.message })
          if (error instanceof z.ZodError) {
            return reply.code(400).send({ __type: 'InvalidParameterException', message: error.message })
          }
          throw error
        } finally {
          save()
        }
      })
    },
    verify: async (token) => {
      if (/^dev\.[^.]+$/.test(token)) return verifyDevToken(token)
      const { sub, email, name } = readToken(token)
      return { id: sub, email, name }
    },
  }
}
