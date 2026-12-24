let currentToken: string | null = import.meta.env.DEV ? 'dev.me23b042' : null

/** The login token sent with every API call. The auth code sets it on sign-in. */
export function setToken(token: string | null): void {
  currentToken = token
}

export function getToken(): string | null {
  return currentToken
}
