import { readFileSync, writeFileSync } from 'node:fs'

const FILE = '.data/api-port'

export const saveApiPort = (port: number) => writeFileSync(FILE, String(port))

/** The port of an API that has `.data/postgres` open. Two programs writing to it at once would mix up its rows. */
export async function runningApiPort(): Promise<string | null> {
  let port: string
  try {
    port = readFileSync(FILE, 'utf8')
  } catch {
    return null
  }
  return fetch(`http://127.0.0.1:${port}/api/health`).then(() => port, () => null)
}
