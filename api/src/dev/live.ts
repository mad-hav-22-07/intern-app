import { checkCaller } from '../../../infra/aws'
import { REGION } from '../../../infra/settings'
import { liveDb } from '../config'
import type { Db } from '../db/client'

const KEYS = ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN']

/** The live database, for a command on a laptop. Refuses root before it connects. */
export function openLiveDb(): Promise<Db> {
  // Given both, the check would look at the keys while the database calls use the profile.
  if (process.env.AWS_PROFILE) for (const name of KEYS) delete process.env[name]
  checkCaller()
  process.env.AWS_REGION = REGION
  return liveDb()
}
