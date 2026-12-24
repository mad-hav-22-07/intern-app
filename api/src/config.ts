import { mkdirSync } from 'node:fs'
import { z } from 'zod'
import { cognitoVerifier, verifyDevToken, type VerifyToken } from './auth'
import { openAuroraDb, openLocalDb, type Db } from './db/client'

const database = z.object({
  DB_NAME: z.string().min(1),
  DB_CLUSTER_ARN: z.string().min(1),
  DB_SECRET_ARN: z.string().min(1),
})
const cognito = z.object({
  COGNITO_USER_POOL_ID: z.string().min(1),
  COGNITO_CLIENT_ID: z.string().min(1),
})

export type Services = { db: Db; verify: VerifyToken }

export function liveDb(env = process.env): Promise<Db> {
  const c = database.parse(env)
  return openAuroraDb({ database: c.DB_NAME, resourceArn: c.DB_CLUSTER_ARN, secretArn: c.DB_SECRET_ARN })
}

export async function awsServices(env = process.env): Promise<Services> {
  const c = cognito.parse(env)
  return {
    db: await liveDb(env),
    verify: await cognitoVerifier(c.COGNITO_USER_POOL_ID, c.COGNITO_CLIENT_ID),
  }
}

/** Accepts any `dev.<roll>` login, so it must never run on a public server. */
export async function localServices(): Promise<Services> {
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) throw new Error('Dev logins are not allowed on Lambda')
  mkdirSync('.data', { recursive: true })
  const { db } = await openLocalDb('.data/postgres')
  return { db, verify: verifyDevToken }
}
