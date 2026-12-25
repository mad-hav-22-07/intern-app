let currentToken: string | null = null
let session = new AbortController()

/** The login token sent with every API call. `lib/auth.ts` sets it. */
export function setToken(token: string | null): void {
  currentToken = token
  if (token !== null) return
  session.abort()
  session = new AbortController()
}

export function getToken(): string | null {
  return currentToken
}

/** Ends when the student signs out, so that nothing they asked for is sent as the next one. */
export const untilSignOut = (): AbortSignal => session.signal
