import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('..', import.meta.url))

// The API looks for `api/drizzle` in the folder it is started from.
process.chdir(root)

export default defineConfig({
  // The API's test helpers import from `@shared`.
  resolve: { alias: { '@shared': `${root}shared` } },
  test: {
    root,
    include: ['infra/test/*.test.ts'],
    hookTimeout: 60_000,
    testTimeout: 30_000,
    // Run what goes to Lambda exactly as it was built.
    server: { deps: { external: [/dist-api/] } },
  },
})
