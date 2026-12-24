import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build as bundle } from 'esbuild'
import { afterEach, expect, test, vi } from 'vitest'
import { build } from 'vite'

/* Signing in without a password, and codes shown on the page, must stop at the laptop. */

const root = fileURLToPath(new URL('../..', import.meta.url))

afterEach(() => vi.unstubAllEnvs())

const LAPTOP_ONLY = [/dev\/cognito/, /DevCode/, /sent on a laptop/, /On this laptop/, /["'`]dev\./]

async function site(mode: 'production' | 'development', env: Record<string, string>) {
  vi.stubEnv('NODE_ENV', mode)
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
  const result = await build({ root, logLevel: 'silent', build: { write: false } })
  if (!('output' in result)) throw new Error('expected one build')
  return result.output.map((file) => ('code' in file ? file.code : String(file.source))).join('\n')
}

test.each([
  ['with a user pool', 'ap-south-1', 'client1'],
  ['with the user pool left out by mistake', '', ''],
])('the live site %s has no laptop sign-in', async (_name, region, client) => {
  const code = await site('production', { VITE_COGNITO_REGION: region, VITE_COGNITO_CLIENT_ID: client })
  expect(code).toContain('ConfirmSignUp')
  for (const mark of LAPTOP_ONLY) expect(code).not.toMatch(mark)
}, 90_000)

test('a development build does have it, so the test above looks for the right words', async () => {
  const code = await site('development', { VITE_COGNITO_REGION: '', VITE_COGNITO_CLIENT_ID: '' })
  for (const mark of LAPTOP_ONLY) expect(code).toMatch(mark)
}, 90_000)

test('the Lambda bundle has no laptop sign-in', async () => {
  // The flags come from the real command, so a change there is tested too.
  const { scripts } = JSON.parse(readFileSync(`${root}/package.json`, 'utf8'))
  expect(scripts['build:api']).toContain('esbuild api/src/lambda.ts --bundle')
  const { outputFiles, metafile } = await bundle({
    absWorkingDir: root,
    entryPoints: ['api/src/lambda.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    alias: { '@shared': './shared', '@': './src' },
    external: ['@electric-sql/pglite'],
    write: false,
    metafile: true,
  })
  expect(Object.keys(metafile.inputs).filter((file) => /^api\/src\/dev/.test(file))).toEqual([])
  const code = outputFiles[0].text
  expect(code).toContain('CognitoJwtVerifier')
  for (const mark of [...LAPTOP_ONLY, /dev\\\./, /not a dev token/]) expect(code).not.toMatch(mark)
}, 60_000)
