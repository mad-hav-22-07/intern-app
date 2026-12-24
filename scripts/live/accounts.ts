import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { Stop } from '../../infra/aws'
import { REGION } from '../../infra/settings'

/** Where the test accounts live: Cognito, or its stand-in when rehearsing. */
export type Accounts = {
  /** Sends no email, and returns the account's id. */
  create: (username: string, who: { email: string; name: string }, password: string) => Promise<string>
  /** Null when there is no such account. */
  idOf: (username: string) => Promise<string | null>
  remove: (username: string) => Promise<void>
}

export const newPassword = () => `a1-${randomBytes(24).toString('base64url')}`

/** Reads `secret` from its input, because every program on the laptop can see another's arguments. */
function aws<T>(args: string[], secret = ''): Promise<T> {
  return new Promise((resolve, reject) => {
    // Detached, so Ctrl+C stops the checks and not the removal that follows.
    const child = spawn('aws', ['cognito-idp', ...args, '--region', REGION, '--output', 'json'], { detached: true })
    let out = ''
    let said = ''
    child.stdout.on('data', (chunk) => (out += chunk))
    child.stderr.on('data', (chunk) => (said += chunk))
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve((out.trim() ? JSON.parse(out) : {}) as T)
      else reject(new Stop(`AWS didn’t do "${args[0]}". It said: ${said.trim()}`))
    })
    child.stdin.on('error', () => undefined)
    child.stdin.end(secret)
  })
}

type Attributes = { Name: string; Value: string }[]
const subOf = (attributes: Attributes) => attributes.find((a) => a.Name === 'sub')!.Value
const isMissing = (error: unknown) => error instanceof Stop && error.message.includes('UserNotFoundException')

export function cognitoAccounts(pool: string): Accounts {
  const one = (username: string) => ['--user-pool-id', pool, '--username', username]
  return {
    async create(username, { email, name }, password) {
      const attributes = [
        { Name: 'email', Value: email },
        { Name: 'email_verified', Value: 'true' },
        { Name: 'name', Value: name },
      ]
      const { User } = await aws<{ User: { Attributes: Attributes } }>([
        'admin-create-user',
        ...one(username),
        '--message-action',
        'SUPPRESS',
        '--user-attributes',
        JSON.stringify(attributes),
      ])
      await aws(['admin-set-user-password', ...one(username), '--permanent', '--password', 'file:///dev/stdin'], password)
      return subOf(User.Attributes)
    },
    async idOf(username) {
      try {
        return subOf((await aws<{ UserAttributes: Attributes }>(['admin-get-user', ...one(username)])).UserAttributes)
      } catch (error) {
        if (isMissing(error)) return null
        throw error
      }
    },
    async remove(username) {
      await aws(['admin-delete-user', ...one(username)]).catch((error) => {
        if (!isMissing(error)) throw error
      })
    },
  }
}
