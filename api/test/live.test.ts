import { spawn } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, expect, test } from 'vitest'

/* The real commands for the live database, with stand-ins for the AWS CLI and the database. */

const root = fileURLToPath(new URL('../..', import.meta.url))
let folder: string
let signedBy: string[]
const database = createServer(async (request, response) => {
  await request.toArray()
  signedBy.push(/Credential=(\w+)/.exec(request.headers.authorization!)![1])
  response.end(JSON.stringify({ records: [[{ stringValue: 'ME23B000' }]] }))
})

beforeEach(async () => {
  signedBy = []
  folder = mkdtempSync(join(tmpdir(), 'internapp-live-'))
  await new Promise<void>((resolve) => database.listen(0, '127.0.0.1', resolve))
})
afterEach(async () => {
  rmSync(folder, { recursive: true })
  await new Promise((resolve) => database.close(resolve))
})

function run(script: string, arn: string, ...args: string[]) {
  // Like the real one, it uses the keys in the environment before the profile.
  writeFileSync(
    join(folder, 'aws'),
    `#!/bin/sh\n[ "$1" = sts ] || exit 1\n[ -z "$AWS_ACCESS_KEY_ID" ] || exit 1\necho '{"Account":"000000000000","Arn":"${arn}"}'\n`,
  )
  chmodSync(join(folder, 'aws'), 0o755)
  writeFileSync(join(folder, 'config'), '[profile ours]\naws_access_key_id = PROFILE\naws_secret_access_key = test\n')
  const command = spawn(process.execPath, ['--import', 'tsx', `scripts/${script}`, ...args], {
    cwd: root,
    env: {
      PATH: `${folder}${delimiter}${process.env.PATH}`,
      TSX_TSCONFIG_PATH: 'api/tsconfig.json',
      AWS_CONFIG_FILE: join(folder, 'config'),
      AWS_SHARED_CREDENTIALS_FILE: '/dev/null',
      AWS_EC2_METADATA_DISABLED: 'true',
      AWS_ENDPOINT_URL_RDS_DATA: `http://127.0.0.1:${(database.address() as AddressInfo).port}`,
      AWS_PROFILE: 'ours',
      AWS_ACCESS_KEY_ID: 'LEFTOVER',
      AWS_SECRET_ACCESS_KEY: 'test',
      DB_NAME: 'internapp',
      DB_CLUSTER_ARN: 'cluster',
      DB_SECRET_ARN: 'secret',
    },
  })
  let said = ''
  command.stdout.on('data', (text) => (said += text))
  command.stderr.on('data', (text) => (said += text))
  return new Promise<{ code: number | null; said: string }>((resolve) =>
    command.on('close', (code) => resolve({ code, said })),
  )
}

test.each([['make-admin.mts', 'me23b000', '--live'], ['prepare-live.mts']])(
  '%s refuses root before it reaches the database',
  async (script, ...args) => {
    const { code, said } = await run(script, 'arn:aws:iam::000000000000:root', ...args)
    expect(code).toBe(1)
    expect(said).toContain('signed in as root')
    expect(signedBy).toEqual([])
  },
  30_000,
)

test('make-admin works with AWS_PROFILE alone, and uses that profile over keys left in the terminal', async () => {
  const { code, said } = await run('make-admin.mts', 'arn:aws:iam::000000000000:user/internapp-admin', 'me23b000', '--live')
  expect(said).toContain('ME23B000 is now an admin.')
  expect(code).toBe(0)
  expect(new Set(signedBy)).toEqual(new Set(['PROFILE']))
}, 30_000)
