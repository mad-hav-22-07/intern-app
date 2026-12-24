let currentToken: string | null = null

/** The login token sent with every API call. `lib/auth.ts` sets it. */
export function setToken(token: string | null): void {
  currentToken = token
}

export function getToken(): string | null {
  return currentToken
}
