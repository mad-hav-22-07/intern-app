import { GetSecretValueCommand, ResourceNotFoundException, SecretsManagerClient } from '@aws-sdk/client-secrets-manager'
import { AiFailure } from './failure'

/** A new key in the secret is used within this long, without a release. */
const KEEP_MS = 5 * 60_000

export type ClaudeKey = {
  /** Null while nobody has put a key in the secret. */
  read: (signal: AbortSignal) => Promise<string | null>
  /** After Claude refuses the key, so the next request looks for a new one. */
  forget: () => void
}

/** On Lambda the key is in Secrets Manager, and is only fetched when a request needs it. */
function keyInSecret(SecretId: string): ClaudeKey {
  const client = new SecretsManagerClient()
  let kept: { key: string; until: number } | null = null
  return {
    async read(abortSignal) {
      if (kept && Date.now() < kept.until) return kept.key
      kept = null
      const { SecretString = '' } = await client
        .send(new GetSecretValueCommand({ SecretId }), { abortSignal })
        .catch((error) => {
          if (error instanceof ResourceNotFoundException) return {} as { SecretString?: string }
          throw error
        })
      // The console can save the same paste as plain text or inside JSON.
      const key = /sk-ant-[\w-]+/.exec(SecretString)?.[0] ?? null
      if (key) kept = { key, until: Date.now() + KEEP_MS }
      return key
    },
    forget() {
      kept = null
    },
  }
}

/** Null when nothing says where a key would be, and then no AI is called. */
export function claudeKey(env = process.env): ClaudeKey | null {
  const { ANTHROPIC_API_KEY, CLAUDE_KEY_SECRET_ARN } = env
  if (ANTHROPIC_API_KEY) return { read: async () => ANTHROPIC_API_KEY, forget: () => undefined }
  return CLAUDE_KEY_SECRET_ARN ? keyInSecret(CLAUDE_KEY_SECRET_ARN) : null
}

/** Null while there is no key. */
export async function readKey(key: ClaudeKey | null, signal: AbortSignal): Promise<string | null> {
  try {
    return (await key?.read(signal)) ?? null
  } catch (error) {
    throw new AiFailure('The secret with the Claude API key couldn’t be read.', signal.aborted ? 'unreachable' : 'broken', false, {
      type: (error as Error).name,
    })
  }
}
