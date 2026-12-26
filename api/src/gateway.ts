import type { UrlEvent } from './site'

/** What we read of a request that came through API Gateway, which is how the site's own address gets here. */
export type GatewayEvent = {
  httpMethod: string
  path: string
  multiValueHeaders: Record<string, string[]> | null
  multiValueQueryStringParameters: Record<string, string[]> | null
  body: string | null
  isBase64Encoded: boolean
  requestContext: { requestId: string; identity: { sourceIp: string } }
}

/** What came more than once becomes one value with commas, as Lambda does for the function's own address. */
function joined(many: Record<string, string[]> | null, nameOf = (name: string) => name) {
  const one = new Map<string, string>()
  for (const [name, values] of Object.entries(many ?? {})) {
    const before = one.get(nameOf(name))
    one.set(nameOf(name), [...(before === undefined ? [] : [before]), ...values].join(','))
  }
  return Object.fromEntries(one)
}

/** Gives both kinds of request one form, so that nothing after this can treat them differently. */
export function asUrlEvent(event: UrlEvent | GatewayEvent): UrlEvent {
  if (!('httpMethod' in event)) return event
  return {
    version: '2.0',
    rawPath: event.path,
    // API Gateway gives the search only in parts. Nothing reads the whole one after this.
    rawQueryString: '',
    queryStringParameters: joined(event.multiValueQueryStringParameters),
    headers: joined(event.multiValueHeaders, (name) => name.toLowerCase()),
    body: event.body ?? undefined,
    isBase64Encoded: event.isBase64Encoded,
    requestContext: {
      requestId: event.requestContext.requestId,
      http: { method: event.httpMethod, sourceIp: event.requestContext.identity.sourceIp },
    },
  }
}

/** Where a page opened at the function's own address goes once the site has moved to `host`. */
export function newAddress({ rawPath, rawQueryString, headers, requestContext }: UrlEvent, host: string): string | undefined {
  if (!['GET', 'HEAD'].includes(requestContext.http.method) || rawPath.startsWith('/assets/')) return undefined
  // An open page asks for its own address before it reloads itself, and the browser wouldn't let that go elsewhere.
  if ((headers['sec-fetch-mode'] ?? 'navigate') !== 'navigate') return undefined
  // Set one by one, so that no path can change the host.
  const to = new URL(`https://${host}`)
  to.pathname = rawPath
  to.search = rawQueryString
  return to.href
}
