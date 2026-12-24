const REGION = import.meta.env.VITE_COGNITO_REGION as string | undefined
const CLIENT_ID = import.meta.env.VITE_COGNITO_CLIENT_ID as string | undefined

export const isCognitoConfigured = Boolean(REGION && CLIENT_ID)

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
    res = await fetch(`https://cognito-idp.${REGION}.amazonaws.com/`, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-amz-json-1.1',
        'x-amz-target': `AWSCognitoIdentityProviderService.${action}`,
      },
      body: JSON.stringify({ ClientId: CLIENT_ID, ...body }),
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

export type Tokens = { IdToken: string; RefreshToken?: string }

async function initiateAuth(AuthFlow: string, AuthParameters: Record<string, string>): Promise<Tokens> {
  const reply = await call<{ AuthenticationResult?: Tokens; ChallengeName?: string }>('InitiateAuth', {
    AuthFlow,
    AuthParameters,
  })
  // Challenges are extra steps, such as MFA, that our user pool doesn't ask for.
  if (!reply.AuthenticationResult) throw new CognitoError('Challenge', reply.ChallengeName)
  return reply.AuthenticationResult
}

export const signIn = (email: string, password: string) =>
  initiateAuth('USER_PASSWORD_AUTH', { USERNAME: email, PASSWORD: password })

/** Works only while refresh token rotation is off in the app client, which is the default. */
export const refresh = (refreshToken: string) =>
  initiateAuth('REFRESH_TOKEN_AUTH', { REFRESH_TOKEN: refreshToken })

export const signUp = (email: string, password: string, name: string) =>
  call('SignUp', {
    Username: email,
    Password: password,
    UserAttributes: [
      { Name: 'email', Value: email },
      { Name: 'name', Value: name },
    ],
  })

export const confirmSignUp = (email: string, code: string) =>
  call('ConfirmSignUp', { Username: email, ConfirmationCode: code })

export const resendCode = (email: string) => call('ResendConfirmationCode', { Username: email })

export const forgotPassword = (email: string) => call('ForgotPassword', { Username: email })

export const confirmForgotPassword = (email: string, code: string, password: string) =>
  call('ConfirmForgotPassword', { Username: email, ConfirmationCode: code, Password: password })

export const revoke = (refreshToken: string) => call('RevokeToken', { Token: refreshToken })
