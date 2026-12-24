const REGION = import.meta.env.VITE_COGNITO_REGION as string | undefined
/** The live site's page brings it, so that the site can be built before the user pool is there. */
const CLIENT_ID: string | undefined =
  import.meta.env.VITE_COGNITO_CLIENT_ID ||
  document.querySelector<HTMLMetaElement>('meta[name="cognito-client-id"]')?.content

export const isCognitoConfigured = Boolean(REGION && CLIENT_ID)

/** Working on a laptop with no user pool. Vite removes everything behind this from a production build. */
export const isDevSignIn = import.meta.env.DEV && !isCognitoConfigured

const ENDPOINT = isDevSignIn ? '/api/dev/cognito' : `https://cognito-idp.${REGION}.amazonaws.com/`

/** `code` is Cognito's own error name, such as `NotAuthorizedException`, or `Offline`. */
export class CognitoError extends Error {
  constructor(
    readonly code: string,
    message = code,
  ) {
    super(message)
  }
}

/** One call to Cognito's public JSON API. These actions need no AWS credentials. */
async function call<T>(action: string, body: object): Promise<T> {
  let res: Response
  let text: string
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-amz-json-1.1',
        'x-amz-target': `AWSCognitoIdentityProviderService.${action}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    })
    text = await res.text()
  } catch {
    throw new CognitoError('Offline')
  }
  // Some successful replies have an empty body, and an outage can answer in HTML.
  const isJson = text.startsWith('{')
  const data = isJson ? JSON.parse(text) : {}
  if (!res.ok) {
    // The name can arrive as `namespace#Name:url`.
    const name = String(data.__type ?? 'Unknown').split(':')[0].split('#').pop()!
    throw new CognitoError(name, data.message)
  }
  return data as T
}

/** For actions a signed-out student may take. The others prove who is asking with an access token. */
const asClient = <T>(action: string, body: object) => call<T>(action, { ClientId: CLIENT_ID, ...body })

export type Tokens = { IdToken: string; AccessToken: string; RefreshToken?: string }

async function initiateAuth(AuthFlow: string, AuthParameters: Record<string, string>): Promise<Tokens> {
  const reply = await asClient<{ AuthenticationResult?: Tokens; ChallengeName?: string }>('InitiateAuth', {
    AuthFlow,
    AuthParameters,
  })
  // Challenges are extra steps, such as MFA, that our user pool doesn't ask for.
  if (!reply.AuthenticationResult) throw new CognitoError('Challenge', reply.ChallengeName)
  return reply.AuthenticationResult
}

export const signIn = (id: string, password: string) =>
  initiateAuth('USER_PASSWORD_AUTH', { USERNAME: id, PASSWORD: password })

/** Works only while refresh token rotation is off in the app client, which is the default. */
export const refresh = (refreshToken: string) =>
  initiateAuth('REFRESH_TOKEN_AUTH', { REFRESH_TOKEN: refreshToken })

/** `DevCode` only comes from the stand-in in `api/src/dev/cognito.ts`, which sends no email. */
export type CodeSent = { DevCode?: string }

export const signUp = (username: string, password: string, email: string) =>
  asClient<CodeSent>('SignUp', {
    Username: username,
    Password: password,
    UserAttributes: [{ Name: 'email', Value: email }],
  })

export const confirmSignUp = (username: string, code: string) =>
  asClient('ConfirmSignUp', { Username: username, ConfirmationCode: code })

export const resendCode = (username: string) =>
  asClient<CodeSent>('ResendConfirmationCode', { Username: username })

export const setName = (accessToken: string, name: string) =>
  call('UpdateUserAttributes', { AccessToken: accessToken, UserAttributes: [{ Name: 'name', Value: name }] })

export const changePassword = (accessToken: string, from: string, to: string) =>
  call('ChangePassword', { AccessToken: accessToken, PreviousPassword: from, ProposedPassword: to })

export const forgotPassword = (email: string) => asClient<CodeSent>('ForgotPassword', { Username: email })

export const confirmForgotPassword = (email: string, code: string, password: string) =>
  asClient('ConfirmForgotPassword', { Username: email, ConfirmationCode: code, Password: password })

export const revoke = (refreshToken: string) => asClient('RevokeToken', { Token: refreshToken })
