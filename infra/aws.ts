import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { stripVTControlCharacters } from 'node:util'
import { REGION } from './settings'

/** A reason to stop that is written for the person running the command. */
export class Stop extends Error {}

export const INFRA = fileURLToPath(new URL('.', import.meta.url))
export const ROOT = fileURLToPath(new URL('..', import.meta.url))

// The aws command would use keys left in the terminal before the chosen profile, and CDK the other way round.
// Every step has to be the person that checkCaller saw.
if (process.env.AWS_PROFILE) {
  for (const name of ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN', 'AWS_DEFAULT_PROFILE']) delete process.env[name]
}

/** Goes in front of a command we tell someone to run, so that it uses the same sign-in as this one. */
export const AS_YOU = process.env.AWS_PROFILE ? `AWS_PROFILE=${process.env.AWS_PROFILE} ` : ''

const IN_OUR_REGION = { AWS_REGION: REGION, AWS_DEFAULT_REGION: REGION }

/** Runs a program and shows what it prints. */
export function run(what: string, command: string, args: string[], cwd = ROOT, env: Record<string, string> = {}) {
  console.log(`\n== ${what}`)
  const { status, error } = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...IN_OUR_REGION, ...env },
  })
  if (status === 0) return
  if (error) console.error(error.message)
  throw new Stop(`"${what}" failed, and nothing after it ran. The reason is above. Once it is fixed, run the same command again.`)
}

/** The same, for a program whose words and result we need too. */
export function runAndRead(what: string, command: string, args: string[], cwd = ROOT) {
  console.log(`\n== ${what}`)
  const { status, error, stdout, stderr } = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, ...IN_OUR_REGION },
  })
  const text = `${stdout ?? ''}${stderr ?? ''}`
  console.log(text)
  if (error) console.error(error.message)
  return { worked: status === 0, text: stripVTControlCharacters(text) }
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
export function findStack(name: string): Stack | null {
  try {
    return read<{ Stacks: Stack[] }>('cloudformation', 'describe-stacks', '--stack-name', name).Stacks[0]
  } catch (error) {
    if (error instanceof Stop && error.message.includes('does not exist')) return null
    throw error
  }
}

/** Null if there is no such stack yet. */
export function stackOutputs(name: string): Record<string, string> | null {
  const stack = findStack(name)
  return stack && Object.fromEntries((stack.Outputs ?? []).map((o) => [o.OutputKey, o.OutputValue]))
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
    throw new Stop('You are signed in as root, which can change every project in this account. Sign in as internapp-admin and try again. ' +
        'If that sign-in has a profile of its own on this laptop, put its name in front of the command: AWS_PROFILE=internapp')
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
