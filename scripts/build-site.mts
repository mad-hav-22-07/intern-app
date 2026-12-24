// Makes the site that goes to Lambda with the API, in dist-api/site. `npm run build:api` runs it.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import { build } from 'vite'
import { TYPES } from '../api/src/site'
import { REGION } from '../infra/settings'

// A laptop's own .env.local must not reach the live site. The function puts the client id in the page,
// because the first release makes the user pool only after you have said yes to these files.
Object.assign(process.env, { NODE_ENV: 'production', VITE_COGNITO_REGION: REGION, VITE_COGNITO_CLIENT_ID: '', VITE_JUDGE0_URL: '' })

const out = fileURLToPath(new URL('../dist-api/site/', import.meta.url))
await build({ logLevel: 'error', build: { outDir: out, emptyOutDir: true } })

for (const coding of ['br', 'gzip', 'identity']) mkdirSync(`${out}${coding}`)
for (const name of readdirSync(`${out}assets`)) {
  if (!TYPES[extname(name)]) throw new Error(`${name} is a new kind of file. Add its type to TYPES in api/src/site.ts.`)
  const file = readFileSync(`${out}assets/${name}`)
  if (name.endsWith('.woff2')) writeFileSync(`${out}identity/${name}`, file)
  else {
    writeFileSync(`${out}br/${name}`, brotliCompressSync(file))
    writeFileSync(`${out}gzip/${name}`, gzipSync(file, { level: 9 }))
  }
}
rmSync(`${out}assets`, { recursive: true })
