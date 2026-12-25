import { mkdirSync } from 'node:fs'
import { z } from 'zod'
import { cognitoVerifier, verifyDevToken, type VerifyToken } from './auth'
import { auroraWaker, openAuroraDb, openLocalDb, type AuroraConfig, type Db } from './db/client'
import { cloudWatch } from './modules/admin/cloudwatch'
import type { ServerNumbers } from './modules/admin/memory'

const database = z.object({
  DB_NAME: z.string().min(1),
  DB_CLUSTER_ARN: z.string().min(1),
  DB_SECRET_ARN: z.string().min(1),
})
const cognito = z.object({
  COGNITO_USER_POOL_ID: z.string().min(1),
  COGNITO_CLIENT_ID: z.string().min(1),
})

/** Lambda sets these two itself. Without them the Server tab says what is missing. */
const lambda = z.object({
  AWS_LAMBDA_FUNCTION_NAME: z.string().min(1).optional(),
  AWS_LAMBDA_LOG_GROUP_NAME: z.string().min(1).optional(),
})

export type Services = {
  db: Db
  verify: VerifyToken
  server?: ServerNumbers
  /** Left out where the database never sleeps. */
  wake?: () => Promise<void>
}

function auroraConfig(env: NodeJS.ProcessEnv): AuroraConfig {
  const c = database.parse(env)
  return { database: c.DB_NAME, resourceArn: c.DB_CLUSTER_ARN, secretArn: c.DB_SECRET_ARN }
}

export function liveDb(env = process.env): Promise<Db> {
  return openAuroraDb(auroraConfig(env))
}

export async function awsServices(env = process.env): Promise<Services> {
  const aurora = auroraConfig(env)
  const c = cognito.parse(env)
  const { AWS_LAMBDA_FUNCTION_NAME, AWS_LAMBDA_LOG_GROUP_NAME } = lambda.parse(env)
  return {
    db: await openAuroraDb(aurora),
    wake: await auroraWaker(aurora),
    verify: await cognitoVerifier(c.COGNITO_USER_POOL_ID, c.COGNITO_CLIENT_ID),
    server: cloudWatch({
      functionName: AWS_LAMBDA_FUNCTION_NAME,
      logGroup: AWS_LAMBDA_LOG_GROUP_NAME,
      cluster: aurora.resourceArn.split(':').at(-1)!,
    }),
  }
}

/** Accepts any `dev.<roll>` login, so it must never run on a public server. */
export async function localServices(): Promise<Services> {
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) throw new Error('Dev logins are not allowed on Lambda')
  mkdirSync('.data', { recursive: true })
  const { db } = await openLocalDb('.data/postgres')
  return { db, verify: verifyDevToken }
}
