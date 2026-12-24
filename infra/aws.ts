import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { REGION } from './settings'

/** A reason to stop that is written for the person running the command. */
export class Stop extends Error {}

export const INFRA = fileURLToPath(new URL('.', import.meta.url))
export const ROOT = fileURLToPath(new URL('..', import.meta.url))

/** Runs a program and shows what it prints. */
export function run(what: string, command: string, args: string[], cwd = ROOT, env: Record<string, string> = {}) {
  console.log(`\n== ${what}`)
  const { status, error } = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, AWS_REGION: REGION, AWS_DEFAULT_REGION: REGION, ...env },
  })
  if (status === 0) return
  if (error) console.error(error.message)
  throw new Stop(`"${what}" failed, and nothing after it ran. The reason is above. Once it is fixed, run the same command again.`)
}

const ask = (args: string[]) => execFileSync('aws', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

/** Asks AWS something that changes nothing. */
export function read<T>(...args: string[]): T {
  try {
    return JSON.parse(ask([...args, '--region', REGION, '--output', 'json']))
  } catch (error) {
    const said = String((error as { stderr?: string }).stderr ?? error).trim()
    throw new Stop(`AWS didn't answer "aws ${args.slice(0, 2).join(' ')}". It said: ${said}`)
  }
}

type Stack = { StackStatus: string; Outputs?: { OutputKey: string; OutputValue: string }[] }

/** Null if there is no such stack yet. */
export function stackOutputs(name: string): Record<string, string> | null {
  try {
    const { Stacks } = read<{ Stacks: Stack[] }>('cloudformation', 'describe-stacks', '--stack-name', name)
    return Object.fromEntries((Stacks[0].Outputs ?? []).map((o) => [o.OutputKey, o.OutputValue]))
  } catch (error) {
    if (error instanceof Stop && error.message.includes('does not exist')) return null
    throw error
  }
}

function configuredRegion(): string {
  try {
    return ask(['configure', 'get', 'region']).trim()
  } catch {
    // It fails when no region is set, and then ours is used.
    return ''
  }
}

/** Refuses the root user and any other region, before anything is changed. Returns the account number. */
export function checkCaller(): string {
  for (const region of [process.env.AWS_REGION, process.env.AWS_DEFAULT_REGION, configuredRegion()]) {
    if (region && region !== REGION) {
      throw new Stop(`Your AWS setup points at ${region}, and everything of ours is in ${REGION}. Run: aws configure set region ${REGION}`)
    }
  }
  const { Account, Arn } = read<{ Account: string; Arn: string }>('sts', 'get-caller-identity')
  if (Arn.endsWith(':root')) {
    throw new Stop('You are signed in as root, which can change every project in this account. Sign in as internapp-admin and try again.')
  }
  console.log(`Signed in as ${Arn.split(':').at(-1)}, in ${REGION}.`)
  return Account
}

/** Runs the whole command, and ends with a plain message if a step stops it. */
export async function main(work: () => Promise<void> | void) {
  try {
    await work()
  } catch (error) {
    if (!(error instanceof Stop)) throw error
    console.error(`\nStopped. ${error.message}`)
    process.exitCode = 1
  }
}
